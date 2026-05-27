# 空地协同智能巡检系统后台版

## 启动

```bat
start-server.cmd
```

或手动执行：

```bash
npm install
npm start
```

前台地址：

```text
http://localhost:3001/
```

后台管理：

```text
http://localhost:3001/admin/
```

## 数据库

SQLite 数据库文件：

```text
data/platform.sqlite
```

后台管理系统当前可管理：

- 无人机数据
- 机器人数据
- 作业事件数据
- 铁路线路数据
- 监控画面源
- 大屏指标
- 系统设置

前台启动时会请求：

```text
/api/bootstrap
```

如果后端可用，页面会使用 SQLite 中的数据；如果直接打开 HTML 文件，则使用前端内置兜底数据。
