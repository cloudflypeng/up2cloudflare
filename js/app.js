const h = preact.h;
const Component = preact.Component;

function StatusIcon({ status }) {
    if (status === 'success') {
        return h('svg', { className: 'status-icon status-success', viewBox: '0 0 16 16', fill: 'none' },
            h('path', { d: 'M13.3333 4L6 11.3333L2.66667 8', stroke: '#10B981', strokeWidth: '1.5', strokeLinecap: 'round', strokeLinejoin: 'round' })
        );
    }
    if (status === 'error') {
        return h('svg', { className: 'status-icon status-error', viewBox: '0 0 16 16', fill: 'none' },
            h('path', { d: 'M12 4L4 12M4 4L12 12', stroke: '#EF4444', strokeWidth: '1.5', strokeLinecap: 'round' })
        );
    }
    return null;
}

function FileItem({ file }) {
    const statusText = file.status === 'uploading'
        ? '上传中 ' + file.percent + '%'
        : file.status === 'success' ? '上传成功'
        : file.status === 'error' ? '上传失败' : '准备中...';
    const fillWidth = (file.status === 'success' ? 100 : (file.percent || 0)) + '%';
    return h('div', { className: 'file-item' },
        h('div', { className: 'file-icon' }, 'IMG'),
        h('div', { className: 'file-info' },
            h('div', { className: 'file-name' }, file.name),
            h('div', { className: 'file-status' }, statusText)
        ),
        h('div', { className: 'file-progress' },
            h('div', { className: 'file-progress-fill', style: { width: fillWidth } })
        ),
        h(StatusIcon, { status: file.status })
    );
}

function ProgressPanel({ files, totalProgress }) {
    const totalPercent = totalProgress.total > 0
        ? Math.round((totalProgress.current / totalProgress.total) * 100) : 0;
    return h('div', { className: 'progress-section active' },
        h('div', { className: 'progress-header' },
            h('span', { className: 'progress-total-label' }, '上传进度'),
            h('span', { className: 'progress-total-percent' }, totalPercent + '%')
        ),
        h('div', { className: 'progress-bar' },
            h('div', { className: 'progress-fill', style: { width: totalPercent + '%' } })
        ),
        h('div', { className: 'file-list' },
            files.map(function (file) { return h(FileItem, { key: file.name, file: file }); })
        )
    );
}

class ConfigForm extends Component {
    constructor(props) {
        super(props);
        this.state = this.resetState(props.config);
    }

    resetState(config) {
        return {
            accessKeyId: (config && config.accessKeyId) || '',
            secretAccessKey: (config && config.secretAccessKey) || '',
            bucket: (config && config.bucket) || '',
            endpoint: (config && config.endpoint) || '',
            region: (config && config.region) || 'auto',
            customDomain: (config && config.customDomain) || ''
        };
    }

    componentDidUpdate(prevProps) {
        if (this.props.config !== prevProps.config) {
            this.setState(this.resetState(this.props.config));
        }
    }

    handleChange = function (e) {
        var obj = {};
        obj[e.target.name] = e.target.value;
        this.setState(obj);
    }.bind(this);

    handleSubmit = function (e) {
        e.preventDefault();
        this.props.onSave(this.state);
    }.bind(this);

    handleTest = function () {
        var s = this.state;
        if (!s.accessKeyId || !s.secretAccessKey || !s.bucket || !s.endpoint) {
            if (window.onNotify) window.onNotify('请先填写完整配置!', 'error');
            return;
        }
        if (window.testConnection) {
            window.testConnection(s);
            if (window.onNotify) window.onNotify('正在测试连接...', 'success');
        }
    }.bind(this);

    handleClear = function () {
        if (window.clearConfig) window.clearConfig();
        if (window.onNotify) window.onNotify('配置已清除', 'success');
        this.props.onSave({
            accessKeyId: '', secretAccessKey: '', bucket: '',
            endpoint: '', region: 'auto', customDomain: ''
        });
    }.bind(this);

    render() {
        var self = this;
        var fields = [
            { label: 'Access Key ID', name: 'accessKeyId', type: 'text', placeholder: '输入 R2 Access Key ID' },
            { label: 'Secret Access Key', name: 'secretAccessKey', type: 'password', placeholder: '输入 R2 Secret Access Key' },
            { label: 'Bucket 名称', name: 'bucket', type: 'text', placeholder: '例如: my-bucket' },
            { label: 'Endpoint', name: 'endpoint', type: 'text', placeholder: 'https://xxx.r2.cloudflarestorage.com' },
            { label: 'Region', name: 'region', type: 'text', placeholder: '默认: auto' },
            { label: '自定义域名 (可选)', name: 'customDomain', type: 'text', placeholder: 'https://cdn.example.com' }
        ];
        return h('div', { className: 'config-content active' },
            h('form', { onSubmit: this.handleSubmit },
                fields.map(function (field) {
                    return h('div', { className: 'form-group', key: field.name },
                        h('label', { htmlFor: field.name }, field.label),
                        h('input', {
                            id: field.name, type: field.type, name: field.name,
                            value: self.state[field.name], onChange: self.handleChange,
                            placeholder: field.placeholder
                        })
                    );
                }),
                h('div', { className: 'btn-group' },
                    h('button', { type: 'submit', className: 'btn btn-primary' }, '保存配置'),
                    h('button', { type: 'button', className: 'btn btn-secondary', onClick: this.handleTest }, '测试连接')
                ),
                h('div', { style: { textAlign: 'center', marginTop: '16px' } },
                    h('button', {
                        type: 'button',
                        style: { background: 'none', border: 'none', color: '#EF4444', fontSize: '12px', cursor: 'pointer', padding: '4px 8px' },
                        onClick: this.handleClear
                    }, '清除配置数据')
                )
            )
        );
    }
}

class App extends Component {
    constructor() {
        super();
        this.state = {
            config: null, configVisible: false, files: [],
            totalProgress: { current: 0, total: 0 }, uploading: false, message: null
        };
    }

    componentDidMount() {
        var self = this;
        var cfg = window.loadConfig ? window.loadConfig() : null;
        self.setState({ config: cfg });

        window.onPluginShow = function (cfg) { self.setState({ config: cfg }); };
        window.updateProgress = function (fileName, percent, status) {
            self.setState(function (prev) {
                var files = prev.files.slice();
                var idx = files.findIndex(function (f) { return f.name === fileName; });
                var file = { name: fileName, percent: percent, status: status };
                if (idx >= 0) { files[idx] = file; } else { files.push(file); }
                return { files: files };
            });
        };
        window.updateTotalProgress = function (current, total) {
            self.setState({ totalProgress: { current: current, total: total } });
        };
        window.onNotify = function (msg, type) {
            self.setState({ message: { msg: msg, type: type } });
            setTimeout(function () { self.setState({ message: null }); }, 3000);
        };
        window.onUploadStart = function () {
            self.setState({ uploading: true, files: [], totalProgress: { current: 0, total: 0 } });
        };
        window.onUploadEnd = function () { self.setState({ uploading: false }); };
        window.onUploadComplete = function (success, fail) {
            self.setState({
                message: { msg: '上传完成! 成功: ' + success + ', 失败: ' + fail, type: fail > 0 ? 'error' : 'success' }
            });
            setTimeout(function () { self.setState({ message: null }); }, 3000);
        };
        window.onShowConfig = function () { self.setState({ configVisible: true }); };
    }

    handleUpload = function () {
        if (window.uploadSelectedImages) window.uploadSelectedImages();
    }.bind(this);

    handleSaveConfig = function (newConfig) {
        if (window.saveConfig) window.saveConfig(newConfig);
        this.setState({ config: newConfig });
        if (newConfig.accessKeyId && newConfig.secretAccessKey && newConfig.bucket && newConfig.endpoint) {
            if (window.initS3Client) window.initS3Client(newConfig);
        }
    }.bind(this);

    render() {
        var self = this;
        var s = self.state;
        return h('div', { className: 'container' },
            h('header', { className: 'header' },
                h('h1', null, 'Up2Cloudflare'),
                h('button', {
                    className: 'settings-btn',
                    onClick: function () { self.setState(function (p) { return { configVisible: !p.configVisible }; }); },
                    title: '设置'
                },
                    h('svg', { width: '20', height: '20', viewBox: '0 0 20 20', fill: 'none' },
                        h('path', { d: 'M10 12.5C11.3807 12.5 12.5 11.3807 12.5 10C12.5 8.61929 11.3807 7.5 10 7.5C8.61929 7.5 7.5 8.61929 7.5 10C7.5 11.3807 8.61929 12.5 10 12.5Z', stroke: 'currentColor', strokeWidth: '1.5', strokeLinecap: 'round', strokeLinejoin: 'round' }),
                        h('path', { d: 'M16.1667 12.5C15.8333 13.1667 16.0833 14.0833 16.6667 14.5833L17.0833 15C17.6667 15.5 17.6667 16.3333 17.0833 16.8333L16.8333 17.0833C16.3333 17.6667 15.5 17.6667 15 17.0833L14.5833 16.6667C14.0833 16.0833 13.1667 15.8333 12.5 16.1667C11.8333 16.5 11.1667 16.5 10.5 16.5H10C9.33333 16.5 8.66667 16.5 8 16.1667C7.33333 15.8333 6.41667 16.0833 5.91667 16.6667L5.5 17.0833C5 17.6667 4.16667 17.6667 3.66667 17.0833L3.41667 16.8333C2.83333 16.3333 2.83333 15.5 3.41667 15L3.83333 14.5833C4.41667 14.0833 4.66667 13.1667 4.33333 12.5C4 11.8333 4 11.1667 4 10.5V10C4 9.33333 4 8.66667 4.33333 8C4.66667 7.33333 4.41667 6.41667 3.83333 5.91667L3.41667 5.5C2.83333 5 2.83333 4.16667 3.41667 3.66667L3.66667 3.41667C4.16667 2.83333 5 2.83333 5.5 3.41667L5.91667 3.83333C6.41667 4.41667 7.33333 4.66667 8 4.33333C8.66667 4 9.33333 4 10 4H10.5C11.1667 4 11.8333 4 12.5 4.33333C13.1667 4.66667 14.0833 4.41667 14.5833 3.83333L15 3.41667C15.5 2.83333 16.3333 2.83333 16.8333 3.41667L17.0833 3.66667C17.6667 4.16667 17.6667 5 17.0833 5.5L16.6667 5.91667C16.0833 6.41667 15.8333 7.33333 16.1667 8C16.5 8.66667 16.5 9.33333 16.5 10V10.5C16.5 11.1667 16.5 11.8333 16.1667 12.5Z', stroke: 'currentColor', strokeWidth: '1.5', strokeLinecap: 'round', strokeLinejoin: 'round' })
                    )
                )
            ),
            s.message ? h('div', { className: 'message message-' + s.message.type + ' active', key: s.message.msg }, s.message.msg) : null,
            h('div', { className: 'upload-section' },
                h('button', { className: 'upload-btn', onClick: self.handleUpload, disabled: s.uploading },
                    s.uploading ? '上传中...' : '上传选中图片'
                ),
                s.files.length > 0 ? h(ProgressPanel, { files: s.files, totalProgress: s.totalProgress }) : null
            ),
            h('div', { className: 'config-section' + (s.configVisible ? ' active' : '') },
                h(ConfigForm, { config: s.config, onSave: self.handleSaveConfig })
            )
        );
    }
}

preact.render(h(App), document.getElementById('root'));
