const resources = {
  uavs: {
    title: '无人机管理',
    desc: '管理无人机名称、状态、电量、位置、速度、链路和任务。保存后前台无人机管理页会读取最新数据。',
    key: 'id',
    fields: ['id', 'name', 'status', 'battery', 'loc', 'x', 'y', 'speed', 'link', 'task']
  },
  robots: {
    title: '机器人管理',
    desc: '管理机器人状态、电量、轨道位置和作业任务。',
    key: 'id',
    fields: ['id', 'name', 'status', 'battery', 'loc', 'x', 'y', 'speed', 'link', 'task']
  },
  jobs: {
    title: '作业管理',
    desc: '管理作业事件、等级、进度、位置和资源归属。',
    key: 'id',
    fields: ['id', 'title', 'level', 'status', 'progress', 'loc', 'owner', 'x', 'y']
  },
  tracks: {
    title: '铁路线路管理',
    desc: '管理第二页可选铁路线路。amap_path 使用 JSON 坐标数组，例如 [[104.1,30.5],[104.2,30.6]]。',
    key: 'id',
    fields: ['id', 'name', 'code', 'region', 'risk', 'length', 'center_lng', 'center_lat', 'amap_path'],
    textarea: ['amap_path']
  },
  'monitor-feeds': {
    title: '监控源管理',
    desc: '管理无人机和机器人页面四宫格监控画面。type 填 uav 或 robot，src 填图片/视频路径。',
    key: 'id',
    fields: ['id', 'type', 'title', 'src', 'sort_order']
  },
  metrics: {
    title: '大屏指标管理',
    desc: '管理首页和协同平台的部分指标。group_name 可填 home 或 platform。',
    key: 'id',
    fields: ['id', 'group_name', 'label', 'value', 'unit', 'color', 'sort_order']
  },
  settings: {
    title: '系统设置',
    desc: '管理系统名称、站点名称、报告模板等后台配置。',
    key: 'key',
    fields: ['key', 'value', 'note']
  }
};

let current = 'uavs';
let rows = [];
let selected = null;

const tabs = document.getElementById('resourceTabs');
const form = document.getElementById('editForm');
const tableHead = document.getElementById('tableHead');
const tableBody = document.getElementById('tableBody');
const pageTitle = document.getElementById('pageTitle');
const pageDesc = document.getElementById('pageDesc');
const tableTitle = document.getElementById('tableTitle');
const searchInput = document.getElementById('searchInput');
const toast = document.getElementById('toast');

function showToast(message, ok = true) {
  toast.textContent = message;
  toast.style.color = ok ? 'var(--green)' : 'var(--red)';
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...options
  });
  const data = await response.json();
  if (!response.ok || data.ok === false) throw new Error(data.error || response.statusText);
  return data;
}

function renderTabs() {
  tabs.innerHTML = Object.entries(resources).map(([id, config]) => (
    `<button class="tab-btn ${id === current ? 'active' : ''}" type="button" data-resource="${id}">${config.title}</button>`
  )).join('');
  tabs.querySelectorAll('[data-resource]').forEach(button => {
    button.addEventListener('click', () => {
      current = button.dataset.resource;
      selected = null;
      loadCurrent();
    });
  });
}

async function loadCurrent() {
  renderTabs();
  const config = resources[current];
  pageTitle.textContent = config.title;
  pageDesc.textContent = config.desc;
  tableTitle.textContent = `${config.title}列表`;
  form.innerHTML = '';
  tableHead.innerHTML = '';
  tableBody.innerHTML = '';
  const data = await api(`/api/admin/${current}`);
  rows = data.rows || [];
  selected = selected || emptyRow(config);
  renderForm(selected);
  renderTable();
  showToast(`已加载 ${rows.length} 条数据`);
}

function emptyRow(config) {
  const row = {};
  config.fields.forEach(field => row[field] = '');
  if ('battery' in row) row.battery = 80;
  if ('progress' in row) row.progress = 0;
  if ('x' in row) row.x = 50;
  if ('y' in row) row.y = 50;
  if ('sort_order' in row) row.sort_order = rows.length + 1;
  if ('amap_path' in row) row.amap_path = '[]';
  return row;
}

function renderForm(row) {
  const config = resources[current];
  form.innerHTML = `
    <div class="form-title">
      <strong>${row[config.key] ? '编辑数据' : '新增数据'}</strong>
      <button type="button" class="mini-btn" id="newBtn">新建</button>
    </div>
    ${config.fields.map(field => renderField(field, row[field] ?? '', config)).join('')}
    <div class="form-actions">
      <button class="primary" type="submit">保存到 SQLite</button>
      <button class="danger" type="button" id="deleteBtn">删除</button>
    </div>
  `;
  form.querySelector('#newBtn').addEventListener('click', () => {
    selected = emptyRow(config);
    renderForm(selected);
  });
  form.querySelector('#deleteBtn').addEventListener('click', removeSelected);
}

function renderField(field, value, config) {
  const readonly = field === 'id' && current === 'monitor-feeds' && value ? 'readonly' : '';
  if ((config.textarea || []).includes(field)) {
    return `<div class="field"><label>${field}</label><textarea name="${field}">${value || ''}</textarea></div>`;
  }
  return `<div class="field"><label>${field}</label><input name="${field}" value="${value || ''}" ${readonly}></div>`;
}

function renderTable() {
  const config = resources[current];
  const keyword = searchInput.value.trim().toLowerCase();
  const filtered = rows.filter(row => JSON.stringify(row).toLowerCase().includes(keyword));
  tableHead.innerHTML = `<tr>${config.fields.map(field => `<th>${field}</th>`).join('')}<th>操作</th></tr>`;
  tableBody.innerHTML = filtered.map(row => `
    <tr>
      ${config.fields.map(field => `<td>${formatCell(row[field])}</td>`).join('')}
      <td><div class="row-actions"><button class="mini-btn" data-edit="${row[config.key]}">编辑</button><button class="mini-btn danger" data-remove="${row[config.key]}">删除</button></div></td>
    </tr>
  `).join('');
  tableBody.querySelectorAll('[data-edit]').forEach(button => {
    button.addEventListener('click', () => {
      selected = rows.find(row => String(row[config.key]) === String(button.dataset.edit)) || emptyRow(config);
      renderForm(selected);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });
  tableBody.querySelectorAll('[data-remove]').forEach(button => {
    button.addEventListener('click', () => removeById(button.dataset.remove));
  });
}

function formatCell(value) {
  if (value === null || value === undefined) return '';
  const text = String(value);
  return text.length > 120 ? `${text.slice(0, 120)}...` : text;
}

function formPayload() {
  const config = resources[current];
  const formData = new FormData(form);
  const payload = {};
  config.fields.forEach(field => {
    payload[field] = formData.get(field);
  });
  ['battery', 'progress', 'x', 'y', 'center_lng', 'center_lat', 'sort_order', 'id'].forEach(field => {
    if (payload[field] !== undefined && payload[field] !== '' && field !== resources[current].key) payload[field] = Number(payload[field]);
  });
  return payload;
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  try {
    const payload = formPayload();
    if (!payload[resources[current].key] && current !== 'monitor-feeds' && current !== 'metrics') {
      throw new Error(`缺少主键字段 ${resources[current].key}`);
    }
    const data = await api(`/api/admin/${current}`, { method: 'POST', body: JSON.stringify(payload) });
    rows = data.rows || [];
    selected = payload;
    renderTable();
    renderForm(selected);
    showToast('保存成功，前台刷新后会显示最新数据。');
  } catch (error) {
    showToast(error.message, false);
  }
});

async function removeSelected() {
  const config = resources[current];
  const payload = formPayload();
  const id = payload[config.key];
  if (!id) return showToast('当前表单没有可删除的主键。', false);
  await removeById(id);
}

async function removeById(id) {
  if (!confirm(`确认删除 ${id} ?`)) return;
  try {
    const data = await api(`/api/admin/${current}/${encodeURIComponent(id)}`, { method: 'DELETE' });
    rows = data.rows || [];
    selected = emptyRow(resources[current]);
    renderForm(selected);
    renderTable();
    showToast('删除成功。');
  } catch (error) {
    showToast(error.message, false);
  }
}

searchInput.addEventListener('input', renderTable);
document.getElementById('refreshBtn').addEventListener('click', loadCurrent);
document.getElementById('healthBtn').addEventListener('click', async () => {
  try {
    const data = await api('/api/health');
    showToast(`服务正常，数据库：${data.dbPath}`);
  } catch (error) {
    showToast(error.message, false);
  }
});

loadCurrent().catch(error => showToast(error.message, false));
