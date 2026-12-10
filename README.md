# Life in Weeks

一个用每一格代表一周的生命周历。可以查看当前周、预计剩余周数和进度，用层级记录时间段，用标注记录事件。

## 本地运行

在项目根目录运行以下命令。项目无需构建或安装前端依赖。

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

启动后打开[生命周历](http://127.0.0.1:8000/)。

静态部署需要 `index.html`、`calendar.js`、`state.js`、`vue.global.prod.js`（Vue 3.5.27）及 `vue.LICENSE`。周历在浏览器本地保存，可通过 JSON 文件备份或恢复。使用相同浏览器和来源（协议、域名和端口）访问时，已保存的数据会自动恢复。[Vue 许可证](vue.LICENSE)

首次使用时只需填写出生日期，默认 4356 周、66 列。支持 52–8000 周和 10–120 列，预计年数按每年 52 周换算，上限取 8000 周。首次设置也可选择「载入示例」。清除数据后可重新设置。

## 文档

- [基本设计书](docs/design.md)
- [设计与实现对照审查](docs/implementation-review.md)
- [头脑风暴与方案整理](docs/brainstorm.md)

## 回归测试

```sh
node --test tests/test_calendar_state.cjs
python3 -B -m unittest discover -s tests -v
```
