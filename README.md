# 前端工程

前端已改为独立 Vite 工程，默认运行在 `5173`，通过 Vite proxy 转发 `/api/*` 到 Java 后端 `5199`。

## 启动

先启动 Java 后端：

```bash
cd ../backend-java
mvn spring-boot:run
```

再启动前端：

```bash
cd ../frontend
npm install
npm run dev
```

访问：

```text
http://127.0.0.1:5173
```

## API 代理

前端代码中仍然使用相对路径：

```js
fetch('/api/health')
fetch('/api/pipeline')
```

开发时由 `vite.config.js` 转发到：

```text
http://127.0.0.1:5199/api/*
```
