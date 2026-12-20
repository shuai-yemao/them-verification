# THEM Verification 快速上手

## 验证传感器数据解析

准备好函数声明、输入格式、错误码定义及已有测试日志。在新会话里选择 THEM Verification，附上相关文件或路径。以下三个请求可以分别使用。

### 1. 嵌入式单元测试生成器

> 为这个函数设计正常、边界和异常输入用例，标明预期结果与未执行项。

参考入口 [embedded-unit-test-generator](../skills/embedded-unit-test-generator/SKILL.md)

### 2. 固件内存分析

> 对照两份 map 文件，列出 RAM 和 Flash 增量最大的段及对应符号。

参考入口 [memory-analysis](../skills/memory-analysis/SKILL.md)

### 3. 系统级测试文档

> 根据需求和已有测试记录整理系统测试矩阵，标出尚无证据的验收条件。

参考入口 [embedded-test-documentation](../skills/embedded-test-documentation/SKILL.md)

## 核对第一个示例

用例表含输入、预期结果、执行状态和证据。没有测试日志时所有新用例均为未运行。

抽查一个边界长度和一个错误码，确认期望值来自接口契约，并核对是否有实际执行日志。

生成用例可离线进行。执行用例需要工程的测试框架，实测需要板卡；产测桌面程序另需 Python 和 PySide6。

[全部技能](skills.md) · [协作和依赖](../README.md)
