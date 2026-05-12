const fs = require('fs');
const path = require('path');
const { S3Client, PutObjectCommand, HeadBucketCommand } = require('@aws-sdk/client-s3');
const { Upload } = require('@aws-sdk/lib-storage');

let CONFIG_FILE = null;
let s3Client = null;
let isUploading = false;

function getConfigPath() {
    if (CONFIG_FILE) return CONFIG_FILE;
    return path.join(__dirname, '..', 'up2cloudflare-config.json');
}

function migrateOldConfig() {
    var oldPath = path.join(__dirname, '..', 'config.json');
    var newPath = getConfigPath();
    if (oldPath === newPath || !fs.existsSync(oldPath)) return;
    try {
        var data = fs.readFileSync(oldPath, 'utf-8');
        fs.writeFileSync(newPath, data, 'utf-8');
        fs.unlinkSync(oldPath);
        console.log('已迁移旧配置到 userData 目录');
    } catch (e) {
        console.error('迁移旧配置失败:', e);
    }
}

function loadConfig() {
    try {
        var p = getConfigPath();
        if (fs.existsSync(p)) {
            return JSON.parse(fs.readFileSync(p, 'utf-8'));
        }
    } catch (e) {
        console.error('Failed to load config:', e);
    }
    return {
        accessKeyId: '', secretAccessKey: '', bucket: '',
        endpoint: '', region: 'auto', customDomain: ''
    };
}

function saveConfig(config) {
    try {
        fs.writeFileSync(getConfigPath(), JSON.stringify(config, null, 2), 'utf-8');
        return true;
    } catch (e) {
        console.error('Failed to save config:', e);
        return false;
    }
}

function clearConfig() {
    try {
        var p = getConfigPath();
        if (fs.existsSync(p)) {
            fs.unlinkSync(p);
        }
        return true;
    } catch (e) {
        console.error('Failed to clear config:', e);
        return false;
    }
}

window.loadConfig = loadConfig;
window.saveConfig = saveConfig;
window.clearConfig = clearConfig;

function initS3Client(config) {
    s3Client = new S3Client({
        region: config.region || 'auto',
        endpoint: config.endpoint,
        credentials: {
            accessKeyId: config.accessKeyId,
            secretAccessKey: config.secretAccessKey
        }
    });
}

window.initS3Client = initS3Client;

function getFileExtension(filePath) {
    return path.extname(filePath).toLowerCase().slice(1);
}

function getContentType(ext) {
    var types = {
        jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png',
        gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml',
        bmp: 'image/bmp', ico: 'image/x-icon'
    };
    return types[ext] || 'application/octet-stream';
}

async function uploadFile(filePath, bucket, key, fileName) {
    var fileStream = fs.createReadStream(filePath);
    var ext = getFileExtension(filePath);

    var upload = new Upload({
        client: s3Client,
        params: {
            Bucket: bucket, Key: key,
            Body: fileStream, ContentType: getContentType(ext)
        }
    });

    upload.on('httpUploadProgress', function (progress) {
        if (progress.total) {
            var pct = Math.round((progress.loaded / progress.total) * 100);
            if (window.updateProgress) window.updateProgress(fileName, pct, 'uploading');
        }
    });

    return await upload.done();
}

function getR2Url(config, key) {
    if (config.customDomain) return config.customDomain + '/' + key;
    return config.endpoint + '/' + config.bucket + '/' + key;
}

async function uploadSelectedImages() {
    if (isUploading) { console.log('上传正在进行中，跳过重复请求'); return; }

    var config = loadConfig();
    if (!config.accessKeyId || !config.secretAccessKey || !config.bucket || !config.endpoint) {
        if (window.onNotify) window.onNotify('请先配置R2凭证', 'error');
        if (window.onShowConfig) window.onShowConfig();
        return;
    }
    if (!s3Client) initS3Client(config);
    if (window.onUploadStart) window.onUploadStart();

    try {
        var items = await eagle.item.getSelected();
        if (!items || items.length === 0) {
            if (window.onNotify) window.onNotify('请先在 Eagle 中选择要上传的图片', 'error');
            if (window.onUploadEnd) window.onUploadEnd();
            return;
        }

        isUploading = true;
        var successCount = 0, failCount = 0, total = items.length;

        for (var i = 0; i < items.length; i++) {
            var item = items[i];
            try {
                var fileName = item.name || path.basename(item.filePath);

                if (item.url && item.url.indexOf('meanc.cc') >= 0) {
                    console.log('图片已有 meanc.cc URL，跳过上传:', item.name);
                    if (window.updateProgress) window.updateProgress(fileName, 100, 'success');
                    successCount++;
                    if (window.updateTotalProgress) window.updateTotalProgress(i + 1, total);
                    continue;
                }

                var key = 'eagle/' + Date.now() + '_' + fileName;
                if (window.updateProgress) window.updateProgress(fileName, 0, 'uploading');

                await uploadFile(item.filePath, config.bucket, key, fileName);
                var url = getR2Url(config, key);
                item.url = url;
                await item.save();

                if (window.updateProgress) window.updateProgress(fileName, 100, 'success');
                successCount++;
            } catch (err) {
                console.error('上传失败:', item.name, err);
                if (window.updateProgress) window.updateProgress(item.name || path.basename(item.filePath), 0, 'error');
                failCount++;
            }
            if (window.updateTotalProgress) window.updateTotalProgress(i + 1, total);
        }

        if (window.onUploadComplete) window.onUploadComplete(successCount, failCount);
    } catch (err) {
        console.error('上传过程出错:', err);
        if (window.onNotify) window.onNotify('上传失败: ' + err.message, 'error');
    } finally {
        isUploading = false;
        if (window.onUploadEnd) window.onUploadEnd();
    }
}

window.uploadSelectedImages = uploadSelectedImages;

async function testConnection(config) {
    try {
        var client = new S3Client({
            region: config.region || 'auto', endpoint: config.endpoint,
            credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey }
        });
        await client.send(new HeadBucketCommand({ Bucket: config.bucket }));
        if (window.onNotify) window.onNotify('连接成功！存储桶验证通过', 'success');
    } catch (err) {
        var msg = '连接失败';
        if (err.name === 'NoSuchBucket') msg = '存储桶不存在，请检查 bucket 名称';
        else if (err.name === 'AccessDenied' || err.name === 'Forbidden') msg = '访问被拒绝，请检查 Access Key 权限';
        else if (err.name === 'CredentialsError' || err.name === 'InvalidAccessKeyId') msg = '凭证无效，请检查 Access Key 和 Secret Key';
        else if (err.code === 'ENOTFOUND' || (err.message && err.message.indexOf('ENOTFOUND') >= 0)) msg = 'Endpoint 地址无法解析';
        else if (err.name === 'TimeoutError' || (err.message && err.message.indexOf('timeout') >= 0)) msg = '连接超时，请检查 Endpoint';
        else msg = '连接失败: ' + (err.message || err.name || '未知错误');
        if (window.onNotify) window.onNotify(msg, 'error');
    }
}

window.testConnection = testConnection;

eagle.onPluginCreate(async function () {
    try {
        var p = await eagle.app.getPath('userData');
        CONFIG_FILE = path.join(p, 'up2cloudflare-config.json');
        migrateOldConfig();
    } catch (e) {
        CONFIG_FILE = path.join(__dirname, '..', 'up2cloudflare-config.json');
    }

    var config = loadConfig();
    if (config.accessKeyId && config.secretAccessKey && config.bucket && config.endpoint) {
        initS3Client(config);
    }
    if (window.onPluginReady) window.onPluginReady();
});

eagle.onPluginRun(function () {
    console.log('eagle.onPluginRun');
    if (window.onPluginRun) window.onPluginRun();
});

eagle.onPluginShow(function () {
    var config = loadConfig();
    if (window.onPluginShow) window.onPluginShow(config);
});
