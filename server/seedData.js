const uavs = [
  { id: 'uav-01', name: '天眼一号', status: '巡检中', battery: 78, loc: 'K123+760', x: 58, y: 38, speed: '42km/h', link: 'N78 18ms', task: '桥隧低空复核' },
  { id: 'uav-02', name: '天眼二号', status: '待命', battery: 92, loc: 'K121+400', x: 35, y: 62, speed: '0km/h', link: 'N78 16ms', task: '站点空域待命' },
  { id: 'uav-07', name: '巡检无人机 07', status: '执行中', battery: 82, loc: 'K124+180', x: 72, y: 48, speed: '35km/h', link: 'N78 21ms', task: '异物事件复核' },
  { id: 'uav-transport', name: '运输无人机', status: '载荷待命', battery: 88, loc: '空地驻站01', x: 18, y: 78, speed: '0km/h', link: 'N78 15ms', task: '机器人投送' }
];

const robots = [
  { id: 'robot-a', name: '铁甲虫A', status: '扫描中', battery: 76, loc: 'K124+050', x: 52, y: 55, speed: '0.8m/s', link: '专网 24ms', task: '轨面裂纹扫描' },
  { id: 'robot-b', name: '清障机械狗', status: '处置中', battery: 95, loc: 'K124+180', x: 70, y: 58, speed: '0.4m/s', link: '专网 22ms', task: '异物抓取' },
  { id: 'robot-c', name: '回收单元', status: '待命', battery: 84, loc: '空地驻站01', x: 20, y: 76, speed: '0m/s', link: '专网 19ms', task: '设备回收' }
];

const monitorFeeds = [
  { type: 'uav', title: '无人机一号前视', src: 'src/drone/1.png', sort_order: 1 },
  { type: 'uav', title: '无人机二号云台', src: 'src/drone/2.png', sort_order: 2 },
  { type: 'uav', title: '巡检无人机 07', src: 'src/drone/3.png', sort_order: 3 },
  { type: 'uav', title: '运输无人机载荷舱', src: 'src/drone/4.png', sort_order: 4 },
  { type: 'robot', title: '机器人前视', src: 'src/robot/1.png', sort_order: 1 },
  { type: 'robot', title: '机械臂视角', src: 'src/robot/2.png', sort_order: 2 },
  { type: 'robot', title: '底盘避障', src: 'src/robot/3.png', sort_order: 3 },
  { type: 'robot', title: '回收单元视角', src: 'src/robot/4.png', sort_order: 4 }
];

const jobs = [
  { id: 'A17', title: '轨道异物侵限', level: 'P1', status: '处理中', progress: 85, loc: 'K124+180', owner: '无人机 07 / 清障机械狗', x: 62, y: 48 },
  { id: 'A16', title: '弓网点云复核', level: 'P2', status: '已闭环', progress: 100, loc: 'K122+640', owner: '天眼一号', x: 38, y: 34 },
  { id: 'A15', title: '轨面裂纹复检', level: 'P2', status: '待派发', progress: 35, loc: 'K121+980', owner: '铁甲虫A', x: 30, y: 62 },
  { id: 'A14', title: '站场障碍排查', level: 'P3', status: '排队中', progress: 18, loc: 'K120+300', owner: '运输无人机', x: 18, y: 42 },
  { id: 'A13', title: '边坡落石复测', level: 'P2', status: '处理中', progress: 62, loc: 'K125+020', owner: '天眼二号 / 铁甲虫A', x: 76, y: 30 },
  { id: 'A12', title: '夜间热源巡查', level: 'P3', status: '待派发', progress: 24, loc: 'K119+860', owner: '待系统派单', x: 12, y: 66 }
];

const platformTracks = [
  { id: 'chengkun', name: '成都近郊实验巡检线', code: 'CD-T001', region: '成都东南山前试验段', risk: 'P2', length: '6.4 km', center: [104.258, 30.552], amapPath: [[104.195, 30.590], [104.212, 30.572], [104.235, 30.579], [104.253, 30.556], [104.277, 30.562], [104.297, 30.539], [104.322, 30.546], [104.343, 30.526]] },
  { id: 'jinghu', name: '京沪干线协同巡检', code: 'JH-G318', region: '华北-华东', risk: 'P1', length: '23.8 km', center: [118.86, 34.45], amapPath: [[116.40, 39.90], [116.83, 38.63], [117.19, 36.68], [117.61, 35.07], [118.36, 33.95], [118.80, 32.06], [119.42, 31.32], [120.16, 30.24], [121.47, 31.23]] },
  { id: 'longhai', name: '陇海通道山地复核线', code: 'LH-L092', region: '西北-中原', risk: 'P2', length: '19.5 km', center: [110.18, 34.55], amapPath: [[103.84, 36.06], [105.71, 34.58], [106.23, 34.26], [107.47, 34.36], [108.94, 34.34], [110.48, 34.62], [112.45, 34.62], [113.62, 34.75], [116.59, 34.42]] },
  { id: 'hukun', name: '沪昆边坡监测联络线', code: 'HK-H211', region: '华东-西南', risk: 'P3', length: '21.2 km', center: [111.28, 28.75], amapPath: [[121.47, 31.23], [120.16, 30.24], [118.80, 28.97], [116.00, 28.68], [113.00, 28.20], [111.30, 27.85], [108.37, 27.72], [106.63, 26.65], [102.83, 24.88]] },
  { id: 'lanxin', name: '兰新荒漠风沙巡查线', code: 'LX-X076', region: '西北风沙区', risk: 'P2', length: '28.6 km', center: [94.75, 41.38], amapPath: [[103.84, 36.06], [101.78, 36.62], [98.50, 39.73], [96.12, 40.52], [93.52, 42.83], [90.16, 42.94], [87.62, 43.82], [84.90, 44.43], [81.32, 43.92]] }
];

const dashboardMetrics = [
  { group_name: 'home', label: '无人机工作/待机', value: '2 / 2', unit: '架', color: '#00f0ff', sort_order: 1 },
  { group_name: 'home', label: '机器人工作/待机', value: '2 / 1', unit: '台', color: '#00f0ff', sort_order: 2 },
  { group_name: 'home', label: '作业处理中/总作业', value: '3 / 17', unit: '单', color: '#00f0ff', sort_order: 3 },
  { group_name: 'platform', label: '系统整体响应时间', value: '< 1.0', unit: 's', color: '#00f0ff', sort_order: 1 },
  { group_name: 'platform', label: '平台告警准确率', value: '99.0', unit: '%', color: '#00f0ff', sort_order: 2 },
  { group_name: 'platform', label: 'UAV 巡航里程', value: '5.8', unit: 'km', color: '#00f0ff', sort_order: 3 },
  { group_name: 'platform', label: '机器人巡航里程', value: '10.3', unit: 'km', color: '#00f0ff', sort_order: 4 }
];

const settings = [
  { key: 'system_name', value: '铁路轨行区智能巡检系统', note: '系统标题' },
  { key: 'site_name', value: '智能空地驻站 01', note: '部署站点' },
  { key: 'report_template', value: 'reports/inspection-report.docx', note: '默认巡检报告模板' }
];

module.exports = { uavs, robots, monitorFeeds, jobs, platformTracks, dashboardMetrics, settings };
