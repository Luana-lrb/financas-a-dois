import {uniqueCardEntries,installmentCents} from '../src/cardSchedule.js';
function monthOffset(m, n) {
    const d = new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1 + n, 1);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
}
function incomeMonthDiff(a, b) { return (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + +b.slice(5, 7) - +a.slice(5, 7); }
function incomeDay(m, d) { return m + '-' + String(Math.min(Number(d) || 1, new Date(+m.slice(0, 4), +m.slice(5, 7), 0).getDate())).padStart(2, '0'); }
function incomeKey(x, m) { return (x.legacySalary !== undefined ? 'salary-' + x.legacySalary : 'income-' + x.id) + '-' + m; }
function incomeEffective(x, m) {
    let q = { ...x, ...(x.legacyMonths?.[m] || {}) };
    for (const r of x.rules || [])
        if (r.future ? m >= r.from : m === r.from)
            q = { ...q, ...r.patch };
    return q;
}
function incomeSchedule(x, m) {
    const q = incomeEffective(x, m), start = q.startDate || q.start + '-01', end = q.endDate || (q.end ? q.end + '-31' : '');
    const date = incomeDay(m, q.due);
    const delta = incomeMonthDiff(q.anchor || start.slice(0, 7), m);
    if (q.status === 'suspended' || q.status === 'ended' || !Number.isSafeInteger(q.amount) || q.amount <= 0 || date < start || end && date > end || delta < 0 || delta % Math.max(1, Number(q.frequency) || 1) !== 0)
        return null;
    return { ...q, date, amount: q.amount };
}
function migrateIncome(s) {
    if (s.incomeSchema === 2)
        return s;
    const c = s.config;
    if (!c)
        return s;
    s.incomeSources = s.incomeSources || [];
    for (let i = 0; i < 2; i++) {
        const old = c.salaries?.[i] || 0;
        const legacyMonths = {};
        for (const [m, v] of Object.entries(s.monthConfig || {})) {
            const cfg = v;
            if (Array.isArray(cfg.salaries))
                legacyMonths[m] = { amount: m >= cfg.start ? Number(cfg.salaries[i] || 0) : 0, due: Number(cfg.salaryDays?.[i] || 5), name: 'Salário • ' + (cfg.names?.[i] || c.names[i]), start: cfg.start, startDate: cfg.start + '-01', anchor: cfg.start };
        }
        const hasHistory = Object.keys(s.overrides || {}).some(k => k.startsWith('salary-' + i + '-')) || (s.entries || []).some((x) => x.recurringOccurrenceId?.startsWith('salary-' + i + '-'));
        if (old > 0 || hasHistory || Object.values(legacyMonths).some((x) => x.amount > 0)) {
            const source = { id: 'legacy-salary-' + i, legacySalary: i, name: 'Salário • ' + c.names[i], person: String(i), category: 'Salário', amount: old, due: Number(c.salaryDays?.[i] || 5), start: c.start, startDate: c.start + '-01', end: '', endDate: '', frequency: 1, account: '', valueKind: 'fixed', status: 'active', legacyMonths };
            if (!s.incomeSources.some((x) => x.id === source.id))
                s.incomeSources.push(source);
        }
    }
    for (const x of s.incomeSources) {
        x.startDate = x.startDate || x.start + '-01';
        x.endDate = x.endDate || (x.end ? incomeDay(x.end, 31) : '');
        x.frequency = Number(x.frequency) || 1;
        x.valueKind = x.valueKind || 'fixed';
        x.status = x.status || 'active';
    }
    // Keep historical virtual receipt IDs, including paid/hidden overrides and materialized entries.
    for (const x of s.incomeSources) {
        const prefix = incomeKey(x, '').slice(0, -1);
        for (const [k, o] of Object.entries(s.overrides || {})) {
            if (k.startsWith(prefix + '-') && o.status === 'paid' && !o.hidden) {
                const m = k.slice(-7), q = incomeSchedule(x, m) || incomeEffective(x, m);
                s.overrides[k] = { name: q.name, person: q.person, category: q.category, account: q.account || '', amount: q.amount, date: incomeDay(m, q.due), ...o, status: 'paid' };
            }
        }
    }
    c.salaries = [0, 0];
    c.salaryDays = [5, 5];
    for (const v of Object.values(s.monthConfig || {})) {
        v.salaries = [0, 0];
        v.salaryDays = [5, 5];
    }
    // A partially completed setup may contain unsaved salary amounts. Keep them as draft sources.
    if (s.setupDraft) {
        const d = s.setupDraft;
        d.sources = d.sources || [];
        for (let i = 0; i < 2; i++) {
            const amount = Number(d.salaries?.[i] || 0);
            const existing = s.incomeSources.find((x) => x.legacySalary === i);
            if (Array.isArray(d.salaries) && (existing ? (amount !== existing.amount || Number(d.salaryDays?.[i] || 5) !== existing.due) : amount > 0))
                d.sources.push({ id: 'draft-salary-' + i, name: existing ? 'Ajuste de ' + existing.name : 'Salário • ' + c.names[i], amount, person: String(i), category: 'Salário', due: Number(d.salaryDays?.[i] || 5), account: '', ...(existing ? { legacyReplacement: existing.id } : {}) });
        }
        delete d.salaries;
        delete d.salaryDays;
    }
    s.incomeSchema = 2;
    return s;
}
function incomeRecurring(s, m) {
    if (s.incomeSchema !== 2) {
        const c = s.monthConfig?.[m] || s.config;
        return (m >= c.start ? (c.salaries || []).reduce((a, b) => a + Number(b || 0), 0) : 0) + (s.incomeSources || []).filter((x) => x.start <= m && (!x.end || m <= x.end)).reduce((n, x) => n + Number(x.amount || 0), 0);
    }
    return (s.incomeSources || []).reduce((n, x) => n + (incomeSchedule(x, m)?.amount || 0), 0);
}
const recurringIncome = incomeRecurring;
const isInstallment = (x) => x.type === 'expense' && !!x.card && x.cardMode !== 'single' && x.cardMode !== 'recurring' && Number(x.originalParts || x.parts || 1) > 1;
function installmentsByMonth(s) {
    const totals = {};
    for (const x of uniqueCardEntries(s.entries || [])) {
        if (!isInstallment(x))
            continue;
        const count = Number(x.parts || 1);
        if (!Number.isInteger(count) || count < 1 || count > 120)
            continue;
        for (let i = 0; i < count; i++) {
            const m = monthOffset(x.first || x.date.slice(0, 7), i);
            if (x.excludedBillMonths?.includes(m))
                continue;
            totals[m] = (totals[m] || 0) + installmentCents(x,m,i,count);
        }
    }
    return totals;
}
function limitInfo(s, m, totals = installmentsByMonth(s)) {
    const income = recurringIncome(s, m), percent = Number(s.config.installmentLimit ?? 10), limit = Math.floor(income * percent / 100), total = totals[m] || 0;
    return { m, income, limit, total, remaining: limit - total, pct: income ? total / income * 100 : 0, usage: limit ? total / limit * 100 : total ? Infinity : 0 };
}
function validatePurchases(previous, next) {
    // Não condicionar gravações não relacionadas à correção de vínculos antigos.
    const accounts = new Set(next.accounts.map(a => a.id));
    const cards = new Map(next.cards.map(c => [c.id,c]));
    for (const c of next.cards) {
        if (c.account && !accounts.has(c.account) && previous.cards.find(p=>p.id===c.id)?.account !== c.account)
            return 'Conta vinculada ao cartão inválida.';
    }
    for (const collection of ['entries','fixed']) {
        const existing = new Map(previous[collection].map(x=>[x.id,x]));
        for (const x of next[collection]) {
            if (collection==='entries' && x.type!=='expense') continue;
            if (x.method!=='Cartão de crédito' || x.setupImported || x.nubankImportKey || x.importFingerprint || x.importedObligation) continue;
            const old = existing.get(x.id);
            if (old && old.method===x.method && old.card===x.card && old.account===x.account) continue;
            const card = cards.get(x.card);
            if (!card || !accounts.has(card.account) || card.account!==x.account)
                return 'Confira o cartão e sua conta bancária vinculada.';
        }
    }
    if (!Number.isFinite(Number(next.config.installmentLimit ?? 10)) || Number(next.config.installmentLimit ?? 10) < 0 || Number(next.config.installmentLimit ?? 10) > 100)
        return 'Limite de parcelas inválido.';
    for (const x of next.entries) {
        if (!isInstallment(x))
            continue;
        if (!Number.isInteger(Number(x.parts)) || Number(x.parts) < 1 || Number(x.parts) > 120 || !/^\d{4}-(0[1-9]|1[0-2])$/.test(x.first || x.date?.slice(0, 7) || '') || !Number.isSafeInteger(x.amount) || x.amount <= 0)
            return 'Parcelamento inválido.';
    }
    for (const x of next.entries) {
        if (x.type === 'expense' && x.card && (!Number.isInteger(Number(x.parts)) || Number(x.parts) < 1 || Number(x.parts) > 120))
            return 'Quantidade de parcelas inválida.';
        if (x.type === 'expense' && x.card && ['single', 'recurring'].includes(x.cardMode) && Number(x.parts) !== 1)
            return 'Compra à vista ou recorrente deve ter uma cobrança por ocorrência.';
    }
    const before = installmentsByMonth(previous);
    const after = installmentsByMonth(next);
    const changed = next.entries.filter((x) => {
        if (!isInstallment(x))
            return false;
        const old = previous.entries.find((y) => y.id === x.id);
        if (!old && x.setupImported === true && next.setupCommit && previous.setupCommit !== next.setupCommit && Number(x.paidBefore) >= 0 && Number(x.originalParts) === Number(x.parts) + Number(x.paidBefore))
            return false;
        // Statement imports document obligations already contracted, not a proposed new purchase.
        if (!old && x.nubankImported === true && typeof x.nubankImportKey === 'string' && x.nubankInvoiceMonth === x.first && Number.isInteger(x.paidBefore) && x.paidBefore >= 0 && Number.isInteger(x.originalParts) && x.originalParts <= 120 && x.paidBefore + x.parts <= x.originalParts && Number.isSafeInteger(x.nubankInstallmentAmount) && x.nubankInstallmentAmount > 0 && x.amount === x.nubankInstallmentAmount * x.parts)
            return false;
        if (!old && x.importedObligation === true && typeof x.importBatch === 'string' && (next.importHistory || []).some((h) => h.id === x.importBatch && h.created?.includes(x.id)))
            return false;
        return !old || old.amount !== x.amount || old.parts !== x.parts || old.first !== x.first || old.card !== x.card || JSON.stringify(old.installmentEdits || {}) !== JSON.stringify(x.installmentEdits || {});
    });
    if (!changed.length)
        return '';
    const affected = installmentsByMonth({ entries: changed });
    const violations = Object.keys(affected).filter(m => {
        const info = limitInfo(next, m, after);
        return (after[m] || 0) > (before[m] || 0) && (!info.income || info.total > info.limit);
    });
    if (!violations.length)
        return '';
    if (violations.some(m => !recurringIncome(next, m)))
        return 'Configure as rendas recorrentes antes de cadastrar parcelas.';
    if (next.config.installmentMode === 'warn' && changed.every((x) => x.limitConfirmed === true))
        return '';
    return 'Limite de parcelas ultrapassado: ' + violations.join(', ') + '. Revise o parcelamento.';
}
function migrateJoint(s) {
    const c = s.config;
    if (!c)
        return s;
    migrateIncome(s);
    for (const x of s.entries || []) {
        if (x.type === 'expense' && x.card) {
            if (Number(x.parts) === 0) {
                x.legacyZeroParts = true;
                x.legacyInstallmentInfo = { parts: x.parts, originalParts: x.originalParts ?? null, paidBefore: x.paidBefore ?? null };
                x.parts = 1;
                x.originalParts = 1;
                x.paidBefore = 0;
                x.cardMode = 'single';
            }
            else if (x.parts == null || x.parts === '')
                x.parts = 1;
            if (!x.cardMode)
                x.cardMode = Number(x.originalParts || x.parts || 1) > 1 ? 'installment' : 'single';
        }
    }
    // Old setup explicitly subtracted the personal opening balances from the joint opening balance.
    // Restore them once, but do not create cash movements or alter the bank accounts.
    if (Array.isArray(c.personalInitial)) {
        c.initial = (Number(c.initial) || 0) + c.personalInitial.reduce((n, x) => n + (Number.isSafeInteger(x) ? Math.max(0, x) : 0), 0);
    }
    const clean = (o) => { if (o) {
        delete o.allowance;
        delete o.allowanceMode;
        delete o.carry;
        delete o.personalInitial;
    } };
    clean(c);
    for (const m of Object.values(s.monthConfig || {}))
        clean(m);
    if (s.setupDraft) {
        delete s.setupDraft.allowance;
        delete s.setupDraft.personal;
    }
    return s;
}
const norm = (s) => s.trim().toLowerCase();
const emailOk = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) && s.length <= 200;
const empty = () => ({
    config: {
        name: 'Nossa família',
        names: ['Integrante 1', 'Integrante 2'],
        salaries: [0, 0],
        salaryDays: [5, 5],
        initial: 0,
        target: 0,
        start: new Date().toISOString().slice(0, 7),
    },
    categories: [
        'Casa e moradia',
        'Alimentação',
        'Restaurantes e delivery',
        'Transporte',
        'Saúde',
        'Educação',
        'Roupas e acessórios',
        'Beleza e cuidados pessoais',
        'Lazer e entretenimento',
        'Presentes e doações',
        'Animais de estimação',
        'Seguros',
        'Impostos e taxas',
        'Tecnologia',
        'Assinaturas',
        'Outras despesas',
    ],
    incomeSchema: 2,
    incomeSources: [],
    entries: [],
    cards: [],
    fixed: [],
    investments: [],
    goals: [],
    accounts: [],
    budgets: {},
    monthConfig: {},
    closed: [],
    overrides: {},
});
function validState(s) {
    if (!s ||
        typeof s !== 'object' ||
        !s.config ||
        typeof s.config.name !== 'string')
        return false;
    if (!Array.isArray(s.config.names) ||
        s.config.names.length !== 2 ||
        !s.config.names.every((x) => typeof x === 'string'))
        return false;
    for (const k of [
        'entries',
        'cards',
        'fixed',
        'investments',
        'goals',
        'accounts',
        'categories',
        'closed',
    ])
        if (!Array.isArray(s[k]))
            return false;
    for (const k of ['budgets', 'monthConfig', 'overrides'])
        if (!s[k] || typeof s[k] !== 'object' || Array.isArray(s[k]))
            return false;
    if (JSON.stringify(s).length > 180000)
        return false;
    for (const k of [
        'entries',
        'fixed',
        'investments',
        'goals',
        'accounts',
        'cards',
    ]) {
        if (s[k].length > 1200)
            return false;
        for (const row of s[k]) {
            if (!row ||
                typeof row.id !== 'string' ||
                typeof row.name !== 'string' ||
                row.name.length > 200)
                return false;
            for (const key of [
                'amount',
                'initial',
                'limit',
                'target',
                'value',
                'paid',
                'planned',
            ])
                if (row[key] !== undefined &&
                    (!Number.isSafeInteger(row[key]) ||
                        Math.abs(row[key]) > 1000000000000))
                    return false;
        }
    }
    // Credit reconciliation metadata is optional and stored in the same family revision.
    const creditMonth = /^\d{4}-(0[1-9]|1[0-2])$/;
    const creditDate = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
    for (const account of s.accounts) {
        if (account.balanceReviews !== undefined && (!Array.isArray(account.balanceReviews) || account.balanceReviews.length > 200 || account.balanceReviews.some((r) => !r || !creditDate.test(r.date) || typeof r.at !== 'string' || !Number.isSafeInteger(r.amount) || Math.abs(r.amount) > 1000000000000)))
            return false;
    }
    for (const card of s.cards) {
        const r = card.creditReview;
        if (r === undefined)
            continue;
        if (!r || typeof r !== 'object' || Array.isArray(r))
            return false;
        if (r.billReferences !== undefined) {
            if (!r.billReferences || typeof r.billReferences !== 'object' || Array.isArray(r.billReferences) || Object.keys(r.billReferences).length > 120)
                return false;
            for (const [m, list] of Object.entries(r.billReferences)) {
                if (!creditMonth.test(m) || !Array.isArray(list) || list.length > 50 || list.some((x) => !x || !creditDate.test(x.date) || typeof x.at !== 'string' || typeof x.apply !== 'boolean' || !Number.isSafeInteger(x.amount) || x.amount < 0 || x.amount > 1000000000000))
                    return false;
            }
        }
        if (r.reference !== undefined) {
            const q = r.reference;
            if (!q || !creditDate.test(q.date) || !Number.isSafeInteger(q.available) || Math.abs(q.available) > 1000000000000 || !Number.isSafeInteger(q.limit) || q.limit < 0 || q.limit > 1000000000000)
                return false;
        }
        if (r.duplicates !== undefined && (!r.duplicates || typeof r.duplicates !== 'object' || Array.isArray(r.duplicates) || Object.keys(r.duplicates).length > 1200 || Object.entries(r.duplicates).some(([k, v]) => k.length > 250 || typeof v !== 'string' || v.length > 250 || k === v)))
            return false;
        if (r.settled !== undefined && (!r.settled || typeof r.settled !== 'object' || Array.isArray(r.settled) || Object.keys(r.settled).length > 600 || Object.entries(r.settled).some(([m, v]) => !creditMonth.test(m) || !v || !creditDate.test(v.date))))
            return false;
    }
    const occurrences = new Set();
    const nubankKeys = new Set();
    const importKeys = new Set();
    const hashes = new Set();
    if (s.importHistory !== undefined) {
        if (!Array.isArray(s.importHistory) || s.importHistory.length > 500)
            return false;
        for (const h of s.importHistory) {
            if (!h || typeof h.id !== 'string' || !(/^[a-f0-9]{64}$/).test(h.hash) || hashes.has(h.hash))
                return false;
            hashes.add(h.hash);
        }
    }
    if (s.statementSnapshots !== undefined && (!Array.isArray(s.statementSnapshots) || s.statementSnapshots.length > 500 || s.statementSnapshots.some((q) => !s.cards.some((c) => c.id === q.card) || !/^\d{4}-(0[1-9]|1[0-2])$/.test(q.month) || !q.summary || !Number.isSafeInteger(q.summary.official))))
        return false;
    const scopePatchOK = (p) => p && typeof p === 'object' && !Array.isArray(p) && Object.keys(p).every(k => ['name', 'amount', 'category', 'person', 'notes'].includes(k)) && (p.notes === undefined || typeof p.notes === 'string' && p.notes.length <= 2000) && Object.keys(p).length > 0 && (p.name === undefined || typeof p.name === 'string' && p.name.trim().length > 0 && p.name.length <= 200) && (p.amount === undefined || Number.isSafeInteger(p.amount) && p.amount > 0 && p.amount <= 1000000000000) && (p.category === undefined || typeof p.category === 'string' && p.category.length <= 200) && (p.person === undefined || ['shared', '0', '1'].includes(p.person));
    for (const row of s.fixed) {
        if (row.billScopeRules !== undefined && (!Array.isArray(row.billScopeRules) || row.billScopeRules.length > 300 || row.billScopeRules.some((r) => !r || !creditMonth.test(r.from) || typeof r.future !== 'boolean' || r.occurrence !== undefined && (typeof r.occurrence !== 'string' || r.occurrence.length > 250) || !(r.hidden === true || scopePatchOK(r.patch)))))
            return false;
    }
    for (const row of s.entries) {
        if (row.incomeDuplicateOf !== undefined && (row.type !== 'income' || typeof row.incomeDuplicateOf !== 'string' || row.incomeDuplicateOf.length > 250))
            return false;
        if (row.incomeDecision !== undefined && (row.type !== 'income' || row.incomeDecision !== 'extra'))
            return false;
        if (row.installmentEdits !== undefined && (!row.installmentEdits || typeof row.installmentEdits !== 'object' || Array.isArray(row.installmentEdits) || Object.keys(row.installmentEdits).length > 120 || Object.entries(row.installmentEdits).some(([m, v]) => !creditMonth.test(m) || !scopePatchOK(v))))
            return false;
        if (row.excludedBillMonths !== undefined && (!Array.isArray(row.excludedBillMonths) || row.excludedBillMonths.length > 120 || new Set(row.excludedBillMonths).size !== row.excludedBillMonths.length || row.excludedBillMonths.some((m) => !creditMonth.test(m))))
            return false;
        if (row.importFingerprint !== undefined) {
            if (typeof row.importFingerprint !== 'string' || row.importFingerprint.length > 1500 || importKeys.has(row.importFingerprint))
                return false;
            importKeys.add(row.importFingerprint);
        }
        if (row.installmentActuals !== undefined) {
            if (!row.installmentActuals || typeof row.installmentActuals !== 'object' || Object.keys(row.installmentActuals).length > 120 || Object.entries(row.installmentActuals).some(([m, v]) => !/^\d{4}-(0[1-9]|1[0-2])$/.test(m) || !Number.isSafeInteger(v) || Number(v) <= 0))
                return false;
        }
        if (row.nubankImportKey !== undefined) {
            if (typeof row.nubankImportKey !== 'string' || row.nubankImportKey.length > 1500 || nubankKeys.has(row.nubankImportKey) || !/^\d{4}-(0[1-9]|1[0-2])$/.test(row.nubankInvoiceMonth || ''))
                return false;
            nubankKeys.add(row.nubankImportKey);
        }
        if (row.recurringOccurrenceId !== undefined) {
            if (typeof row.recurringOccurrenceId !== 'string' || occurrences.has(row.recurringOccurrenceId) || !s.overrides[row.recurringOccurrenceId]?.hidden)
                return false;
            if (!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(row.date || ''))
                return false;
            occurrences.add(row.recurringOccurrenceId);
        }
        if (row.firstBillDay != null && (!Number.isInteger(row.firstBillDay) || row.firstBillDay < 1 || row.firstBillDay > 31))
            return false;
        if (row.billMonth !== undefined && (row.type !== 'payment' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(row.billMonth) || !s.cards.some((c) => c.id === row.card) || !Number.isSafeInteger(row.amount) || row.amount <= 0 || !['paid', 'pending'].includes(row.status)))
            return false;
    }
    if (!Array.isArray(s.config.salaries) || s.config.salaries.length !== 2 || !s.config.salaries.every((x) => Number.isSafeInteger(x) && Number(x) >= 0))
        return false;
    if (s.incomeSources !== undefined) {
        if (!Array.isArray(s.incomeSources) || s.incomeSources.length > 1200 || new Set(s.incomeSources.map((x) => x.id)).size !== s.incomeSources.length)
            return false;
        const fields = (x) => x && typeof x === 'object' && !Array.isArray(x) && Object.keys(x).every(k => ['name', 'person', 'category', 'amount', 'due', 'account', 'frequency', 'start', 'startDate', 'end', 'endDate', 'anchor', 'valueKind', 'status', 'notes'].includes(k)) && (x.notes === undefined || typeof x.notes === 'string' && x.notes.length <= 2000) && (x.name === undefined || typeof x.name === 'string' && x.name.trim().length > 0 && x.name.length <= 200) && (x.amount === undefined || Number.isSafeInteger(x.amount) && x.amount >= 0 && x.amount <= 1000000000000) && (x.due === undefined || Number.isInteger(x.due) && x.due >= 1 && x.due <= 31) && (x.frequency === undefined || [1, 2, 3, 6, 12].includes(x.frequency)) && (x.status === undefined || ['active', 'suspended', 'ended'].includes(x.status)) && (x.valueKind === undefined || ['fixed', 'variable'].includes(x.valueKind)) && (x.person === undefined || ['0', '1', 'shared'].includes(x.person)) && (x.category === undefined || typeof x.category === 'string') && (x.account === undefined || typeof x.account === 'string') && ['start', 'end', 'anchor'].every(k => x[k] === undefined || x[k] === '' || creditMonth.test(x[k])) && ['startDate', 'endDate'].every(k => x[k] === undefined || x[k] === '' || creditDate.test(x[k]));
        for (const x of s.incomeSources) {
            if (!x.id || !x.name || !Number.isSafeInteger(x.amount) || x.amount < 0 || !creditMonth.test(x.start))
                return false;
            if (x.rules !== undefined && (!Array.isArray(x.rules) || x.rules.length > 300 || x.rules.some((r) => !r || !creditMonth.test(r.from) || typeof r.future !== 'boolean' || !fields(r.patch))))
                return false;
        }
    }
    return true;
}
export { norm, emailOk, empty, validState, migrateJoint, validatePurchases };
