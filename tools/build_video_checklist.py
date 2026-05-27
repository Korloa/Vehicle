from pathlib import Path

from docx import Document
from docx.enum.section import WD_ORIENT
from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor


OUT = Path("空地协同智能巡检系统_视频录制清单.docx")


def set_font(run, size=8.7, bold=False, color=None):
    run.font.name = "Microsoft YaHei"
    run._element.rPr.rFonts.set(qn("w:eastAsia"), "Microsoft YaHei")
    run.font.size = Pt(size)
    run.bold = bold
    if color:
        run.font.color.rgb = RGBColor(*color)


def shade(cell, fill):
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = tc_pr.find(qn("w:shd"))
    if shd is None:
        shd = OxmlElement("w:shd")
        tc_pr.append(shd)
    shd.set(qn("w:fill"), fill)


def cell_text(cell, text, bold=False, color=None):
    cell.text = ""
    p = cell.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    run = p.add_run(text)
    set_font(run, bold=bold, color=color)
    cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER


def make_table(doc, headers, rows, widths):
    table = doc.add_table(rows=1, cols=len(headers))
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.style = "Table Grid"
    for i, (header, width) in enumerate(zip(headers, widths)):
        cell = table.rows[0].cells[i]
        cell.width = Inches(width)
        shade(cell, "07556B")
        cell_text(cell, header, bold=True, color=(255, 255, 255))
    for row_index, row in enumerate(rows):
        cells = table.add_row().cells
        for i, (text, width) in enumerate(zip(row, widths)):
            cells[i].width = Inches(width)
            cell_text(cells[i], text)
        if row_index % 2 == 0:
            for cell in cells:
                shade(cell, "F3FAFC")
    doc.add_paragraph()
    return table


def build():
    doc = Document()
    section = doc.sections[0]
    section.orientation = WD_ORIENT.LANDSCAPE
    section.page_width = Inches(11)
    section.page_height = Inches(8.5)
    section.top_margin = Inches(0.55)
    section.bottom_margin = Inches(0.55)
    section.left_margin = Inches(0.55)
    section.right_margin = Inches(0.55)

    for style_name in ["Normal", "Title", "Heading 1", "Heading 2"]:
        style = doc.styles[style_name]
        style.font.name = "Microsoft YaHei"
        style._element.rPr.rFonts.set(qn("w:eastAsia"), "Microsoft YaHei")
    doc.styles["Normal"].font.size = Pt(9.5)
    doc.styles["Title"].font.size = Pt(22)
    doc.styles["Title"].font.bold = True
    doc.styles["Heading 1"].font.size = Pt(14)
    doc.styles["Heading 1"].font.bold = True
    doc.styles["Heading 1"].font.color.rgb = RGBColor(0, 85, 110)

    title = doc.add_paragraph(style="Title")
    title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    title.add_run("空地协同智能巡检系统视频录制清单")

    subtitle = doc.add_paragraph()
    subtitle.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = subtitle.add_run(
        "用于正式录屏与素材补拍；录制画面必须来自真实系统模块，不出现“演示模式、导演台、脚本清单”等字样。"
    )
    set_font(run, size=10, color=(80, 95, 110))

    make_table(
        doc,
        ["项目", "内容", "备注"],
        [
            [
                "系统入口",
                "start-server.cmd 启动后访问 http://localhost:8091/orginal.html",
                "正式录屏建议全屏浏览器打开，避免地址栏与下载栏干扰。",
            ],
            [
                "录制原则",
                "所有画面通过首页、指挥调度平台、无人机管理、机器人管理、作业管理、设置、报告页完成",
                "不要录制任何开发者工具、演示页、脚本页或后台说明文字。",
            ],
            [
                "主线事件",
                "无人机发现大型障碍物 -> 平台回传坐标 -> 调度机器人抵近 -> 机器人无法清障 -> 平台升级救援 -> 无人机接驳/投送 -> 报告生成",
                "旁白围绕无人化闭环、5G 回传、边缘计算、分级预警和协同调度展开。",
            ],
        ],
        [1.4, 5.6, 4.0],
    )

    doc.add_heading("一、正式录屏分段总清单", level=1)
    segment_rows = [
        ["01", "首页状态总览", "首页", "系统工作正常、无人机/机器人工作待机数量、作业处理数量", "当前系统工作正常，进入空地协同巡检流程。", "不出现窗格地图，只录首页科技大屏状态。"],
        ["02", "全国选线与成都实验线", "指挥调度平台", "中国地图、全国铁路网络、成都附近短实验线路默认选中", "平台从全国路网中选择成都东南山前实验段。", "点击铁路应有拉近效果。"],
        ["03", "巡检参数配置与启动", "指挥调度平台右侧参数栏", "巡检方式、无人机数量、机器人数量、优先级、开始巡检按钮", "系统自动完成资源编队并启动任务链路。", "点击开始巡检，保留加载动画。"],
        ["04", "运行态地图与任务流水", "指挥调度平台运行页", "3D 场景、铁路高亮、设备点缓慢移动、左右窗格数据 Loading 后出现", "平台毫秒级响应，分布式微服务统筹空中与地面单元。", "地图背景仅此页使用 background/new 视觉。"],
        ["05", "无人机总览", "无人机管理 > 无人机总览", "总体数据、mini-map、四宫格监控画面、无人机状态列表", "组网无人机负责大范围非接触式弓网检测。", "总览页不展示 3D 模型。"],
        ["06", "无人机详情与第一视角", "无人机管理 > 巡检无人机-07", "实时视频、Auto/接管控制、3D 模型、状态、位置、链路、任务", "高清相机与激光雷达采集弓网点云数据。", "需要补拍或后期叠加红框“大型障碍物”。"],
        ["07", "平台事件回传与设备点弹窗", "指挥调度平台运行页", "点击无人机/机器人点弹出状态菜单和 3D 预览，展示查看详情按钮", "无人机坐标通过 5G 链路回传平台。", "可从弹窗跳转到无人机或机器人详情。"],
        ["08", "机器人总览", "机器人管理 > 机器人总览", "总体数据、mini-map、四宫格监控画面、机器人状态列表", "平台检索最近地面巡检单元进行抵近处理。", "总览页不展示 3D 模型。"],
        ["09", "机器人详情与 RGB-D 测距", "机器人管理 > 清障机械狗", "机器人实时视角、Auto/接管控制、3D 模型、状态、位置、电量、任务日志", "机器人以 PID 步态控制前往障碍物，并利用 RGB-D 相机测距估算体积。", "测距数据可由旁白或后期小窗补充。"],
        ["10", "作业管理闭环链路", "作业管理", "上方作业地图、指标卡片、折线图、事件处理阶段、作业列表", "一个作业覆盖检测、研判、派单、处置、归档完整事件流。", "点击派单/复核/归档等按钮体现交互。"],
        ["11", "救援升级与无人机接驳", "作业管理 + 无人机/机器人详情切换", "机器人请求救援、平台升级预警、运输无人机待命或详情页", "机器人判断物理特征阈值超限，平台自动分级并调度支援。", "接驳、登机、锁扣合、负重起飞建议用补拍/CG 素材。"],
        ["12", "并行作业与视觉共享", "无人机管理 + 机器人管理", "无人机四宫格、机器人四宫格、对应状态列表与详情画面", "无人机负责接触网检测，机器人负责轨面检测；遮挡时无人机为机器人补盲。", "可分屏录制两个模块或后期拼接。"],
        ["13", "设置与系统能力补充", "设置", "无人机设置、机器人设置、平台展示设置、通用设置、其它设置、关于", "系统支持设备策略、展示参数、链路策略与运行模式配置。", "录制 10-15 秒即可。"],
        ["14", "结束巡检与完成页", "指挥调度平台运行页按 Ctrl+S", "5 秒结束倒计时、巡检完成详情、归档结果、查看作业、重新巡检按钮", "系统回收任务流并生成闭环巡检结果。", "全屏模式下 Ctrl+S 已被系统接管。"],
        ["15", "生成巡检报告", "巡检完成页", "生成巡检报告菜单、选择 DOCX、页面内预览、下载 DOCX 按钮", "平台自动生成巡检报告，替代人工记录。", "只录 DOCX，页面内预览即可。"],
    ]
    make_table(doc, ["序号", "视频段落", "系统模块/路径", "必须录到的画面", "建议旁白", "检查点"], segment_rows, [0.45, 1.35, 1.65, 3.0, 3.0, 1.8])

    doc.add_heading("二、素材补拍与后期叠加清单", level=1)
    asset_rows = [
        ["A01", "无人机从机巢起飞", "慢动作起飞、机巢、航线接入", "用于衔接“组网无人机率先升空”。"],
        ["A02", "无人机掠过铁轨第一视角", "铁轨、道岔、边坡、速度感", "可使用现有无人机视频或补拍真实铁路素材。"],
        ["A03", "大型落石/障碍物识别", "地面障碍物、红色检测框“大型障碍物”", "后期叠加红框和置信度 96.4%。"],
        ["A04", "机器人在道砟区行走", "稳定步态、边坡/隧道/道砟切换", "突出 PID 步态控制与复杂地形适应。"],
        ["A05", "RGB-D 测距画面", "距离数值逐渐变化、体积估算", "可叠加测距 HUD：2.8m -> 1.4m -> 0.6m。"],
        ["A06", "机械臂抓取失败", "抓取、重物超限、红灯、松开", "对应 2kg 阈值超限和分级预警。"],
        ["A07", "无人机降落接驳机器人", "无人机降落、接驳平台展开、机器人登机、电磁锁扣合", "如果没有真实素材，可用 CG 或局部特写替代。"],
        ["A08", "无人机负重转运", "搭载机器人起飞、跨区域移动、平稳落地", "用于“跨区域机动”段落。"],
        ["A09", "浓雾/遮挡补盲", "机器人视野受阻、无人机补盲画面、平台信息传递", "可后期加雾层和数据流线。"],
        ["A10", "操作员收尾", "点击报告、轻松微笑、平台大屏数据汇聚", "最后 5-8 秒收束。"],
    ]
    make_table(doc, ["编号", "素材名称", "画面要求", "用途说明"], asset_rows, [0.6, 2.0, 4.0, 4.0])

    doc.add_heading("三、正式录制禁忌与验收勾选", level=1)
    check_rows = [
        ["画面禁忌", "不得出现“演示模式、导演台、脚本清单、开发者工具、控制台报错、文件路径、浏览器下载栏”。"],
        ["交互真实性", "所有系统画面必须通过顶部六个业务模块、地图点位、详情按钮、作业按钮、报告按钮进行真实点击。"],
        ["叙事完整性", "必须形成“发现事件 -> 平台研判 -> 资源调度 -> 现场处置 -> 升级救援 -> 数据归档 -> 报告生成”的闭环。"],
        ["画面连续性", "同一事件建议统一使用 A17 / K124+180 / 成都东南山前实验段，避免地名和编号混乱。"],
        ["录制质量", "全屏 1920x1080 或以上，鼠标移动慢，点击前停顿 0.5 秒，关键画面至少停留 3 秒。"],
        ["报告收尾", "最后必须录到 DOCX 生成、页面内预览和下载按钮，证明系统具备自动报告能力。"],
    ]
    make_table(doc, ["类别", "验收要求"], check_rows, [1.5, 9.5])

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = p.add_run("建议按本清单分段录制，最终剪辑时按系统交互运行过程脚本顺序串联。")
    set_font(run, size=9, color=(90, 105, 120))

    doc.save(OUT)
    print(OUT.resolve())


if __name__ == "__main__":
    build()
