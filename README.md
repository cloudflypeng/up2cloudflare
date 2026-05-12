# Up2Cloudflare

将 Eagle 选中图片一键上传到 Cloudflare R2 存储桶。

## 使用

1. 安装插件，点击图标打开窗口
2. 点击右上角 ⚙️，填写 R2 信息后保存
3. 在 Eagle 中选中图片，点击「上传选中图片」
4. 已有 `meanc.cc` 链接的图片会自动跳过

## 配置项

| 字段 | 说明 |
|------|------|
| Access Key ID | R2 API 令牌 Access Key |
| Secret Access Key | R2 API 令牌 Secret Key |
| Bucket | 存储桶名称 |
| Endpoint | 端点地址，格式 `https://<account>.r2.cloudflarestorage.com` |
| 自定义域名 | (可选) 上传后生成的访问链接 |

## 数据安全

- 配置保存在 Eagle 用户数据目录，不会被插件打包带走
- 卸载后可手动删除：`~/Library/Application Support/Eagle/userData/up2cloudflare-config.json`
- 图片直传 R2，不经过第三方
