// ===== Util =====
const fmtCurrency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const fmtNumber = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 });
const nowISO = () => new Date().toISOString();

function gramsFrom(value, unit) {
    const v = isNaN(value) ? 0 : Number(value);
    return unit === 'kg' ? v * 1000 : v; // returns grams
}
function pricePerGram(price, unit) {
    const p = isNaN(price) ? 0 : Number(price);
    return unit === 'perkg' ? p / 1000 : p;
}
function calcTotal(weight, wUnit, price, pUnit) {
    return gramsFrom(weight, wUnit) * pricePerGram(price, pUnit);
}
function showToast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.hidden = false;
    setTimeout(() => { el.hidden = true; }, 2500);
}

// ===== Estado & Persistência =====
const DEFAULT_MATERIALS = ['Ferro', 'Cobre', 'Alumínio', 'Latão', 'Aço Inox'];
const state = {
    materials: [],
    stock: /** @type {Record<string, {qty_g:number, avg_cost_per_g:number}>} */ ({}),
    purchases: [], // {date, material, qty_g, price_per_g, total}
    sales: [], // {date, material, qty_g, price_per_g, total}
};

function loadState() {
    try {
        const raw = localStorage.getItem('scrap-app');
        if (raw) {
            const parsed = JSON.parse(raw);
            Object.assign(state, parsed);
        } else {
            state.materials = DEFAULT_MATERIALS.slice();
            state.materials.forEach(m => state.stock[m] = { qty_g: 0, avg_cost_per_g: 0 });
        }
    } catch (e) {
        console.error('Falha ao carregar estado', e);
        state.materials = DEFAULT_MATERIALS.slice();
        state.materials.forEach(m => state.stock[m] = { qty_g: 0, avg_cost_per_g: 0 });
    }
}
function saveState() {
    localStorage.setItem('scrap-app', JSON.stringify(state));
}

// ===== Aquela ajudada UI =====
function refreshMaterialSelects() {
    const selects = [document.getElementById('compMaterial'), document.getElementById('vendMaterial')];
    selects.forEach(sel => {
        sel.innerHTML = '';
        state.materials.forEach(m => {
            const opt = document.createElement('option');
            opt.value = m; opt.textContent = m; sel.appendChild(opt);
        });
    });
}
function refreshMaterialsChips() {
    const wrap = document.getElementById('listaMateriais');
    wrap.innerHTML = '';
    state.materials.forEach(m => {
        const chip = document.createElement('div');
        chip.className = 'chip';
        chip.innerHTML = `<span>${m}</span>`;
        const btn = document.createElement('button');
        btn.title = 'Remover'; btn.textContent = '×';
        btn.onclick = () => removeMaterial(m);
        chip.appendChild(btn);
        wrap.appendChild(chip);
    });
}
function refreshStockTable() {
    const tbody = document.querySelector('#tblEstoque tbody');
    tbody.innerHTML = '';
    let totalValue = 0;
    state.materials.forEach(m => {
        const stk = state.stock[m] || { qty_g: 0, avg_cost_per_g: 0 };
        const qtyKg = stk.qty_g / 1000;
        const avgPerKg = stk.avg_cost_per_g * 1000;
        const value = qtyKg * avgPerKg;
        totalValue += value;

        const tr = document.createElement('tr');
        tr.innerHTML = `
      <td>${m}</td>
      <td>${fmtNumber.format(qtyKg)}</td>
      <td>${fmtCurrency.format(avgPerKg || 0)}</td>
      <td>${fmtCurrency.format(value || 0)}</td>
    `;
        tbody.appendChild(tr);
    });
    document.getElementById('estoqueTotal').textContent = fmtCurrency.format(totalValue);
}
function refreshHistoryTables() {
    const cBody = document.querySelector('#tblCompras tbody');
    const vBody = document.querySelector('#tblVendas tbody');
    cBody.innerHTML = '';
    vBody.innerHTML = '';
    state.purchases.slice().reverse().forEach(r => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
      <td>${new Date(r.date).toLocaleString('pt-BR')}</td>
      <td>${r.material}</td>
      <td>${fmtNumber.format(r.qty_g / 1000)} kg</td>
      <td>${fmtCurrency.format(r.price_per_g * 1000)} / kg</td>
      <td>${fmtCurrency.format(r.total)}</td>
    `;
        cBody.appendChild(tr);
    });
    state.sales.slice().reverse().forEach(r => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
      <td>${new Date(r.date).toLocaleString('pt-BR')}</td>
      <td>${r.material}</td>
      <td>${fmtNumber.format(r.qty_g / 1000)} kg</td>
      <td>${fmtCurrency.format(r.price_per_g * 1000)} / kg</td>
      <td>${fmtCurrency.format(r.total)}</td>
    `;
        vBody.appendChild(tr);
    });
}

// ===== Materiais =====
function addMaterial(name) {
    const n = (name || '').trim();
    if (!n) return showToast('Informe um nome de material.');
    if (state.materials.includes(n)) return showToast('Material já existe.');
    state.materials.push(n);
    state.stock[n] = { qty_g: 0, avg_cost_per_g: 0 };
    saveState();
    refreshMaterialSelects();
    refreshMaterialsChips();
    refreshStockTable();
}
function removeMaterial(name) {
    if (!confirm(`Remover material "${name}"?`)) return;
    state.materials = state.materials.filter(m => m !== name);
    delete state.stock[name];
    saveState();
    refreshMaterialSelects();
    refreshMaterialsChips();
    refreshStockTable();
}

// ===== Compras =====
function updateCompraTotal() {
    const w = document.getElementById('compPeso').value;
    const wUn = document.getElementById('compPesoUn').value;
    const p = document.getElementById('compPreco').value;
    const pUn = document.getElementById('compPrecoUn').value;
    const total = calcTotal(w, wUn, p, pUn);
    document.getElementById('compTotal').textContent = fmtCurrency.format(total || 0);
}
function submitCompra(ev) {
    ev.preventDefault();
    const mat = document.getElementById('compMaterial').value;
    const w = Number(document.getElementById('compPeso').value);
    const wUn = document.getElementById('compPesoUn').value;
    const p = Number(document.getElementById('compPreco').value);
    const pUn = document.getElementById('compPrecoUn').value;
    if (!mat) return showToast('Selecione um material.');
    if (!(w > 0)) return showToast('Informe um peso válido.');
    if (!(p >= 0)) return showToast('Informe um preço válido.');

    const qty_g = gramsFrom(w, wUn);
    const price_per_g = pricePerGram(p, pUn);
    const total = qty_g * price_per_g;

    // Atualiza estoque: custo médio ponderado
    const stk = state.stock[mat] || { qty_g: 0, avg_cost_per_g: 0 };
    const newQty = stk.qty_g + qty_g;
    const newAvg = newQty === 0 ? 0 : ((stk.qty_g * stk.avg_cost_per_g) + total) / newQty;
    state.stock[mat] = { qty_g: newQty, avg_cost_per_g: newAvg };

    state.purchases.push({ date: nowISO(), material: mat, qty_g, price_per_g, total });
    saveState();
    refreshStockTable();
    refreshHistoryTables();
    updateVendEstoqueInfo();
    showToast('Compra registrada!');
    document.getElementById('formCompra').reset();
    updateCompraTotal();
}

// ===== Vendas =====
function updateVendaTotal() {
    const w = document.getElementById('vendPeso').value;
    const wUn = document.getElementById('vendPesoUn').value;
    const p = document.getElementById('vendPreco').value;
    const pUn = document.getElementById('vendPrecoUn').value;
    const total = calcTotal(w, wUn, p, pUn);
    document.getElementById('vendTotal').textContent = fmtCurrency.format(total || 0);
}
function updateVendEstoqueInfo() {
    const mat = document.getElementById('vendMaterial').value;
    const stk = state.stock[mat] || { qty_g: 0, avg_cost_per_g: 0 };
    document.getElementById('vendEstoqueInfo').textContent = `Disponível: ${fmtNumber.format(stk.qty_g / 1000)} kg | Custo médio: ${fmtCurrency.format(stk.avg_cost_per_g * 1000)} / kg`;
}
function submitVenda(ev) {
    ev.preventDefault();
    const mat = document.getElementById('vendMaterial').value;
    const w = Number(document.getElementById('vendPeso').value);
    const wUn = document.getElementById('vendPesoUn').value;
    const p = Number(document.getElementById('vendPreco').value);
    const pUn = document.getElementById('vendPrecoUn').value;
    if (!mat) return showToast('Selecione um material.');
    if (!(w > 0)) return showToast('Informe um peso válido.');
    if (!(p >= 0)) return showToast('Informe um preço válido.');

    const qty_g = gramsFrom(w, wUn);
    const price_per_g = pricePerGram(p, pUn);
    const total = qty_g * price_per_g;

    const stk = state.stock[mat] || { qty_g: 0, avg_cost_per_g: 0 };
    if (stk.qty_g < qty_g) return showToast('Estoque insuficiente para esta venda.');

    state.stock[mat] = { qty_g: stk.qty_g - qty_g, avg_cost_per_g: stk.avg_cost_per_g };
    state.sales.push({ date: nowISO(), material: mat, qty_g, price_per_g, total });
    saveState();
    refreshStockTable();
    refreshHistoryTables();
    updateVendEstoqueInfo();
    showToast('Venda registrada!');
    document.getElementById('formVenda').reset();
    updateVendaTotal();
}

// ===== Export/Import/Zerar =====
function doExport() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'dados-sucatas.json'; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function doImport(file) {
    const reader = new FileReader();
    reader.onload = () => {
        try {
            const imported = JSON.parse(reader.result.toString());
            // validações simples
            if (!Array.isArray(imported.materials) || !imported.stock) throw new Error('JSON inválido.');
            Object.assign(state, imported);
            saveState();
            refreshMaterialSelects();
            refreshMaterialsChips();
            refreshStockTable();
            refreshHistoryTables();
            updateVendEstoqueInfo();
            showToast('Dados importados com sucesso!');
        } catch (e) {
            console.error(e);
            showToast('Falha ao importar JSON.');
        }
    };
    reader.readAsText(file);
}
function doZerar() {
    if (!confirm('Tem certeza que deseja zerar todos os dados?')) return;
    localStorage.removeItem('scrap-app');
    state.materials = DEFAULT_MATERIALS.slice();
    state.stock = {}; state.materials.forEach(m => state.stock[m] = { qty_g: 0, avg_cost_per_g: 0 });
    state.purchases = []; state.sales = [];
    saveState();
    refreshMaterialSelects();
    refreshMaterialsChips();
    refreshStockTable();
    refreshHistoryTables();
    updateVendEstoqueInfo();
    showToast('Dados zerados.');
}

// ===== Navegação de Abas =====
function setupTabs() {
    const btns = document.querySelectorAll('.tab-btn');
    const tabs = document.querySelectorAll('.tab');
    btns.forEach(btn => btn.addEventListener('click', () => {
        btns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const id = btn.getAttribute('data-tab');
        tabs.forEach(t => t.classList.toggle('active', t.id === id));
    }));
}

// ===== Inicialização =====
function init() {
    loadState();
    refreshMaterialSelects();
    refreshMaterialsChips();
    refreshStockTable();
    refreshHistoryTables();
    setupTabs();

    // Compras
    ['compPeso', 'compPesoUn', 'compPreco', 'compPrecoUn'].forEach(id => {
        document.getElementById(id).addEventListener('input', updateCompraTotal);
        document.getElementById(id).addEventListener('change', updateCompraTotal);
    });
    document.getElementById('formCompra').addEventListener('submit', submitCompra);
    document.getElementById('btnAddMaterial').addEventListener('click', () => {
        const name = prompt('Nome do novo material:');
        if (name) addMaterial(name);
    });

    // Vendas
    ['vendPeso', 'vendPesoUn', 'vendPreco', 'vendPrecoUn'].forEach(id => {
        document.getElementById(id).addEventListener('input', updateVendaTotal);
        document.getElementById(id).addEventListener('change', updateVendaTotal);
    });
    document.getElementById('formVenda').addEventListener('submit', submitVenda);
    document.getElementById('vendMaterial').addEventListener('change', updateVendEstoqueInfo);
    updateVendEstoqueInfo();

    // Config
    document.getElementById('btnSalvarMaterial').addEventListener('click', () => {
        const n = document.getElementById('novoMaterial').value;
        addMaterial(n);
        document.getElementById('novoMaterial').value = '';
    });

    // Export/Import/Zerar
    document.getElementById('btnExport').addEventListener('click', doExport);
    document.getElementById('fileImport').addEventListener('change', (ev) => {
        const f = ev.target.files[0];
        if (f) doImport(f);
    });
    document.getElementById('btnZerar').addEventListener('click', doZerar);

    // Inicializa totais
    updateCompraTotal();
    updateVendaTotal();
}

document.addEventListener('DOMContentLoaded', init);
