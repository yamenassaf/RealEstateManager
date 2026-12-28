/**
 * ============================================================================
 * الوحدة 4: App Controller (إدارة الشاشات والكيانات)
 * ============================================================================
 * مقسمة بوضوح إلى وحدات فرعية مستقلة لكل كائن:
 * - PropertiesView: العقارات والمناطق والعدادات
 * - TenantsView: المستأجرون
 * - ContractsView: العقود والأرشيف
 * -     // ========================================================================
    // 5. وحدة فواتير الخدمات (الماء والكهرباء والاستيراد والتقسيم)
    // ========================================================================
    BillsView: {
        render(container) {
            const bills = DB.Repos.Bills.getAllDetailed();

            container.innerHTML = `
                <div class="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
                    <h4 class="mb-0"><i class="bi bi-receipt me-1"></i> فواتير الخدمات (ماء وكهرباء)</h4>
                    <div class="d-flex flex-wrap gap-2">
                        <button class="btn btn-outline-secondary btn-sm" id="btnCopyBillsTable"><i class="bi bi-clipboard-check me-1"></i> نسخ الجدول</button>
                        <button class="btn btn-outline-primary btn-sm" id="btnImportBillsCSV"><i class="bi bi-file-earmark-arrow-up me-1"></i> استيراد ملف CSV</button>
                        <button class="btn btn-primary btn-sm" id="btnAddManualBill"><i class="bi bi-plus-lg me-1"></i> فاتورة جديدة (يدوي)</button>
                    </div>
                </div>

                <div class="row g-2 mb-3 filter-bar">
                    <div class="col-12 col-md-8">
                        <input type="text" class="form-control" id="billSearch" placeholder="بحث ذكي بالعقار، رقم العداد، الدورة، المبلغ...">
                    </div>
                    <div class="col-12 col-md-4">
                        <select class="form-select" id="billStatusFilter">
                            <option value="all" selected>جميع الفواتير</option>
                            <option value="review_required">بانتظار المراجعة والتدقيق فقط</option>
                            <option value="posted">المرحّلة والمعتمدة فقط</option>
                            <option value="needs_recalc">فواتير تتطلب إعادة احتساب (لتغير العقود)</option>
                        </select>
                    </div>
                </div>

                <div class="table-responsive shadow-sm rounded">
                    <table class="table table-hover align-middle border mb-0" id="billsTable">
                        <thead class="table-light">
                            <tr>
                                <th>العقار</th>
                                <th>نوع الخدمة</th>
                                <th>رقم العداد</th>
                                <th>الدورة</th>
                                <th>فترة الفاتورة</th>
                                <th>المبلغ الإجمالي</th>
                                <th>الحالة</th>
                                <th>المصدر</th>
                                <th>إجراءات</th>
                            </tr>
                        </thead>
                        <tbody id="billTableBody"></tbody>
                    </table>
                </div>
            `;

            const renderRows = () => {
                const search = document.getElementById('billSearch').value;
                const statusFilter = document.getElementById('billStatusFilter').value;
                const tbody = document.getElementById('billTableBody');

                const filtered = bills.filter(b => {
                    if (statusFilter === 'review_required' && b.status !== 'review_required') return false;
                    if (statusFilter === 'posted' && b.status !== 'posted') return false;
                    if (statusFilter === 'needs_recalc' && b.needs_recalc !== 1) return false;
                    return Logic.smartMatch(`${b.prop_desc} ${b.meter_number} ${b.bill_type} ${b.cycle_code} ${b.amount}`, search);
                });

                if (filtered.length === 0) {
                    tbody.innerHTML = '<tr><td colspan="9" class="text-center text-muted py-4">لا توجد فواتير مطابقة</td></tr>';
                    return;
                }

                tbody.innerHTML = filtered.map(b => {
                    let statusBadge = b.status === 'posted'
                        ? '<span class="badge bg-success">مرحّلة</span>'
                        : '<span class="badge bg-warning text-dark">بانتظار المراجعة</span>';

                    if (b.needs_recalc === 1) {
                        statusBadge += ' <span class="badge bg-danger ms-1" title="تغيرت تواريخ عقود هذا العقار بعد إصدار الفاتورة">تتطلب إعادة احتساب</span>';
                    }

                    const sourceBadge = b.source === 'csv'
                        ? '<span class="badge bg-info text-dark">CSV</span>'
                        : '<span class="badge bg-secondary">يدوي</span>';

                    return `
                        <tr>
                            <td class="fw-bold">${b.prop_desc}</td>
                            <td>${b.bill_type}</td>
                            <td class="font-monospace">${b.meter_number}</td>
                            <td class="fw-bold">${b.cycle_code}</td>
                            <td class="small">${Logic.formatDatePlain(b.period_start)} إلى ${Logic.formatDatePlain(b.period_end)}</td>
                            <td class="fw-bold">${Logic.formatSYP(b.amount)}</td>
                            <td>${statusBadge}</td>
                            <td>${sourceBadge}</td>
                            <td class="text-nowrap">
                                <button class="btn btn-sm btn-outline-primary me-1" onclick="App.BillsView.openReviewModal(${b.id})" title="عرض وتدقيق التقسيمات"><i class="bi bi-eye"></i> التدقيق</button>
                                <button class="btn btn-sm btn-outline-danger" onclick="App.BillsView.remove(${b.id})" title="حذف الفاتورة"><i class="bi bi-trash"></i></button>
                            </td>
                        </tr>
                    `;
                }).join('');
            };

            renderRows();
            document.getElementById('billSearch').addEventListener('input', renderRows);
            document.getElementById('billStatusFilter').addEventListener('change', renderRows);
            document.getElementById('btnCopyBillsTable').addEventListener('click', () => UI.copyTable('billsTable'));
            document.getElementById('btnAddManualBill').addEventListener('click', () => this.openManualForm());
            document.getElementById('btnImportBillsCSV').addEventListener('click', () => this.openImportModal());
        },

        openManualForm() {
            const meters = DB.Repos.Meters.getAllWithProperty();
            if (meters.length === 0) {
                UI.showAlert('يجب إضافة عداد ماء أو كهرباء لعقار واحد على الأقل قبل إدخال الفواتير.', 'تنبيه', 'warning');
                return;
            }

            UI.openModal('إدخال فاتورة خدمات يدوياً', `
                <form id="manualBillForm">
                    <div class="row">
                        <div class="col-12 col-md-6 mb-3">
                            <label class="form-label">العداد والعقار المرتبط *</label>
                            <select class="form-select" id="mbMeter" required>
                                <option value="" selected disabled>-- اختر العداد --</option>
                                ${meters.map(m => `<option value="${m.id}" data-prop="${m.property_id}" data-type="${m.meter_type}">${m.meter_type}: ${m.meter_number} (${m.prop_desc})</option>`).join('')}
                            </select>
                        </div>
                        <div class="col-12 col-md-6 mb-3">
                            <label class="form-label">دورة الفاتورة (مثلاً: 2026-1 أو 2026/02) *</label>
                            <input type="text" class="form-control" id="mbCycle" placeholder="سنة-رقم الدورة (1 إلى 6)" required>
                            <div class="form-text">كل دورة تمتد لشهرين (1=كانون الثاني وشباط، 2=آذار ونيسان...).</div>
                        </div>
                    </div>
                    <div class="row">
                        <div class="col-12 col-md-6 mb-3">
                            <label class="form-label">إجمالي مبلغ الفاتورة (ل.س) *</label>
                            <input type="number" class="form-control fw-bold" id="mbAmount" min="0" step="1" required>
                        </div>
                        <div class="col-12 col-md-6 mb-3">
                            <label class="form-label">نوع الفاتورة</label>
                            <input type="text" class="form-control bg-body-secondary text-body" id="mbTypeDisplay" readonly placeholder="يُحدد تلقائياً من العداد">
                        </div>
                    </div>
                    <div class="alert alert-info py-2 small">
                        <i class="bi bi-info-circle me-1"></i> سيقوم النظام تلقائياً بتحديد تواريخ بداية ونهاية الدورة واقتراح تقسيم المبالغ بناءً على عقود المستأجرين خلال تلك الفترة.
                    </div>
                    <div class="text-end">
                        <button type="submit" class="btn btn-primary"><i class="bi bi-check-lg me-1"></i> حفظ ومعاينة التقسيم</button>
                    </div>
                </form>
            `);

            const meterSelect = document.getElementById('mbMeter');
            meterSelect.addEventListener('change', () => {
                const opt = meterSelect.selectedOptions[0];
                if (opt) {
                    document.getElementById('mbTypeDisplay').value = opt.dataset.type;
                }
            });

            document.getElementById('manualBillForm').addEventListener('submit', async (e) => {
                e.preventDefault();
                const meterId = parseInt(meterSelect.value, 10);
                const opt = meterSelect.selectedOptions[0];
                const propertyId = parseInt(opt.dataset.prop, 10);
                const billType = opt.dataset.type;
                const cycleInput = document.getElementById('mbCycle').value;
                const amount = Logic.parseIntStrict(document.getElementById('mbAmount').value);

                const cycleObj = Logic.parseBillingCycle(cycleInput);
                if (!cycleObj) {
                    await UI.showAlert('صيغة الدورة غير صالحة. يرجى إدخال السنة ورقم الدورة بالشكل الصحيح (مثال: 2026-1 أو 2026/2).');
                    return;
                }

                if (DB.Repos.Bills.existsByMeterAndCycle(meterId, cycleObj.code)) {
                    await UI.showAlert('توجد مسبقاً فاتورة مسجلة لهذا العداد في نفس الدورة. لا يمكن تكرار نفس العداد في نفس الدورة.');
                    return;
                }

                const billId = await DB.Repos.Bills.createWithAutoSplit({
                    meter_id: meterId,
                    property_id: propertyId,
                    bill_type: billType,
                    cycle_code: cycleObj.code,
                    period_start: cycleObj.period_start,
                    period_end: cycleObj.period_end,
                    amount,
                    source: 'manual'
                });

                UI.closeModal();
                this.openReviewModal(billId);
                App.renderView('bills');
            });
        },

        openImportModal() {
            UI.openModal('استيراد فواتير الخدمات عبر ملف CSV', `
                <div class="mb-3">
                    <label class="form-label">اختر ملف CSV للفواتير *</label>
                    <input type="file" class="form-control" id="csvFileInput" accept=".csv,.txt">
                    <div class="form-text mt-1">
                        تنسيق الأعمدة المطلوبة في الملف: <strong>نوع الفاتورة (ماء أو كهرباء)، الدورة (مثلاً 2026-1)، رقم العداد، القيمة</strong>.<br>
                        يتم تجاهل سطر الترويسة الأول تلقائياً، وتدعم الفاصلة (<code>,</code>) أو المنقوطة (<code>;</code>).
                    </div>
                </div>
                <div class="text-end">
                    <button type="button" class="btn btn-primary" id="btnPreviewCSV"><i class="bi bi-search me-1"></i> فحص ومعاينة الملف</button>
                </div>
                <div id="csvPreviewArea" class="mt-3"></div>
            `);

            document.getElementById('btnPreviewCSV').addEventListener('click', async () => {
                const fileInput = document.getElementById('csvFileInput');
                if (!fileInput.files[0]) {
                    await UI.showAlert('يرجى اختيار ملف CSV أولاً.');
                    return;
                }
                const text = await fileInput.files[0].text();
                const rows = Logic.parseBillsCSV(text);
                const area = document.getElementById('csvPreviewArea');

                if (rows.length === 0) {
                    area.innerHTML = '<div class="alert alert-warning">الملف فارغ أو لا يحتوي على بيانات صالحة.</div>';
                    return;
                }

                // التحقق من صحة السطور ومطابقة العدادات والتكرارات
                const validRecords = [];
                const errors = [];
                const seenInBatch = new Set();

                rows.forEach(r => {
                    const typeClean = r.raw_type.trim();
                    if (typeClean !== 'ماء' && typeClean !== 'كهرباء') {
                        errors.push(`السطر ${r.line_number}: نوع الفاتورة "${r.raw_type}" غير متاح (يجب أن يكون 'ماء' أو 'كهرباء').`);
                        return;
                    }

                    const cycleObj = Logic.parseBillingCycle(r.raw_cycle);
                    if (!cycleObj) {
                        errors.push(`السطر ${r.line_number}: صيغة الدورة "${r.raw_cycle}" غير صالحة (مثال: 2026-1).`);
                        return;
                    }

                    const meterNum = Logic.normalizeDigits(r.raw_meter).trim();
                    const meter = DB.Repos.Meters.findByTypeAndNumber(typeClean, meterNum);
                    if (!meter) {
                        errors.push(`السطر ${r.line_number}: العداد (${typeClean}: ${meterNum}) غير معرف في النظام.`);
                        return;
                    }

                    const amount = Logic.parseIntStrict(r.raw_amount);
                    if (amount <= 0) {
                        errors.push(`السطر ${r.line_number}: القيمة المالية غير صالحة.`);
                        return;
                    }

                    const batchKey = `${meter.id}_${cycleObj.code}`;
                    if (seenInBatch.has(batchKey)) {
                        errors.push(`السطر ${r.line_number}: تكرار لنفس العداد (${meterNum}) في نفس الدورة (${cycleObj.code}) داخل الملف.`);
                        return;
                    }
                    seenInBatch.add(batchKey);

                    if (DB.Repos.Bills.existsByMeterAndCycle(meter.id, cycleObj.code)) {
                        errors.push(`السطر ${r.line_number}: الفاتورة للعداد (${meterNum}) والدورة (${cycleObj.code}) مسجلة مسبقاً في القاعدة.`);
                        return;
                    }

                    validRecords.push({
                        meter_id: meter.id,
                        property_id: meter.property_id,
                        bill_type: typeClean,
                        cycle_code: cycleObj.code,
                        period_start: cycleObj.period_start,
                        period_end: cycleObj.period_end,
                        amount
                    });
                });

                area.innerHTML = `
                    <div class="card p-3 bg-body-secondary border text-body">
                        <h6 class="fw-bold mb-2"><i class="bi bi-file-earmark-check me-1"></i> تقرير الفحص والمعاينة:</h6>
                        <p class="mb-1">📊 إجمالي السطور المقروءة: <strong>${rows.length}</strong></p>
                        <p class="mb-1 text-success">✅ السطور السليمة الجاهزة للاستيراد: <strong>${validRecords.length}</strong></p>
                        <p class="mb-2 text-danger">❌ السطور المخالفة أو التي تحتوي أخطاء/تكرار: <strong>${errors.length}</strong></p>
                        
                        ${errors.length > 0 ? `
                            <div class="alert alert-danger py-2 small mb-2" style="max-height: 150px; overflow-y: auto;">
                                <ul class="mb-0 ps-3">
                                    ${errors.map(e => `<li>${e}</li>`).join('')}
                                </ul>
                            </div>
                        ` : ''}

                        <div class="text-end mt-2">
                            <button class="btn btn-success" id="btnConfirmImport" ${validRecords.length === 0 ? 'disabled' : ''}>
                                <i class="bi bi-cloud-arrow-up me-1"></i> اعتماد واستيراد (${validRecords.length}) فاتورة سليمة
                            </button>
                        </div>
                    </div>
                `;

                const confirmBtn = document.getElementById('btnConfirmImport');
                if (confirmBtn) {
                    confirmBtn.onclick = async () => {
                        const res = await DB.Repos.Bills.importBatch(validRecords);
                        UI.closeModal();
                        await UI.showAlert(`تم استيراد الفواتير بنجاح!
- تم ترحيل ${res.postedCount} فاتورة لمستأجر واحد تلقائياً.
- تم تحويل ${res.reviewCount} فاتورة تحتاج تدقيق وتقسيم لقائمة المراجعة.`, 'نجاح الاستيراد', 'success');
                        App.renderView('bills');
                    };
                }
            });
        },

        async openReviewModal(billId, forceRecalc = false) {
            let bill = DB.Repos.Bills.getById(billId);
            if (!bill) return;

            // تحديث التقسيمات المقترحة تلقائياً وفق أحدث تواريخ العقود إذا كانت الفاتورة تتطلب إعادة احتساب
            if (bill.needs_recalc === 1 || forceRecalc) {
                await DB.Repos.Bills.refreshSplitsFromCurrentContracts(billId);
                bill = DB.Repos.Bills.getById(billId);
            }
            const splits = DB.Repos.Bills.getSplits(billId);

            const isPosted = bill.status === 'posted';

            UI.openModal(`تدقيق ومعاينة الفاتورة: ${bill.bill_type} - عداد (${bill.meter_number}) - دورة ${bill.cycle_code}`, `
                <div class="mb-3">
                    <div class="row g-2 p-3 bg-body-secondary rounded border mb-3 text-body">
                        <div class="col-6 col-md-3">العقار: <strong class="d-block">${bill.prop_desc}</strong></div>
                        <div class="col-6 col-md-3">إجمالي الفاتورة: <strong class="d-block text-primary">${Logic.formatSYP(bill.amount)}</strong></div>
                        <div class="col-6 col-md-3">فترة الدورة: <strong class="d-block date-rtl">${Logic.formatDatePlain(bill.period_start)} ~ ${Logic.formatDatePlain(bill.period_end)}</strong></div>
                        <div class="col-6 col-md-3">الحالة: <strong class="d-block">${isPosted ? '<span class="text-success">مرحّلة ومعتمدة</span>' : '<span class="text-warning">بانتظار المراجعة</span>'}</strong></div>
                    </div>
                    ${bill.review_reason ? `<div class="alert alert-warning py-2 small mb-3"><i class="bi bi-info-circle me-1"></i> <strong>ملاحظة الخوارزمية:</strong> ${bill.review_reason}</div>` : ''}
                    
                    <div class="d-flex justify-content-between align-items-center mb-2">
                        <h6 class="fw-bold mb-0">توزيع المبالغ على المستأجرين (حسب الأيام):</h6>
                        <button type="button" class="btn btn-sm btn-outline-secondary" onclick="App.BillsView.openReviewModal(${bill.id}, true)">
                            <i class="bi bi-arrow-clockwise me-1"></i> إعادة احتساب وفق العقود الحالية
                        </button>
                    </div>
                    <form id="approveSplitsForm">
                        <div class="table-responsive">
                            <table class="table table-bordered align-middle mb-3" id="splitsTable">
                                <thead class="table-light">
                                    <tr>
                                        <th>المستأجر</th>
                                        <th>فترة التداخل</th>
                                        <th>عدد الأيام</th>
                                        <th>المبلغ المقترح (ل.س)</th>
                                        <th>المبلغ النهائي المعتمد (ل.س)</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${splits.map((s, idx) => `
                                        <tr>
                                            <td class="fw-bold">${s.first_name} ${s.father_name} ${s.last_name} <span class="small text-muted d-block">(${s.national_id})</span></td>
                                            <td class="small date-rtl">${Logic.formatDatePlain(s.overlap_start)} ~ ${Logic.formatDatePlain(s.overlap_end)}</td>
                                            <td class="text-center">${s.days_count} يوم</td>
                                            <td>${Logic.formatSYP(s.suggested_amount)}</td>
                                            <td>
                                                <input type="hidden" name="contract_id" value="${s.contract_id || ''}">
                                                <input type="hidden" name="tenant_id" value="${s.tenant_id}">
                                                <input type="hidden" name="overlap_start" value="${s.overlap_start}">
                                                <input type="hidden" name="overlap_end" value="${s.overlap_end}">
                                                <input type="hidden" name="days_count" value="${s.days_count}">
                                                <input type="hidden" name="suggested_amount" value="${s.suggested_amount}">
                                                <input type="number" class="form-control form-control-sm fw-bold split-amount-input" value="${s.final_amount}" min="0" step="1" required>
                                            </td>
                                        </tr>
                                    `).join('') || '<tr><td colspan="5" class="text-center text-muted">لا توجد حصص مسجلة (العقار شاغر طوال الدورة)</td></tr>'}
                                </tbody>
                            </table>
                        </div>
                        <div class="d-flex justify-content-between align-items-center">
                            <span class="small text-muted">مجموع المبالغ المعتمدة: <strong id="totalAllocatedDisplay">0 ل.س</strong></span>
                            <button type="submit" class="btn btn-success"><i class="bi bi-check-circle-fill me-1"></i> اعتماد وترحيل الفاتورة</button>
                        </div>
                    </form>
                </div>
            `);

            const inputs = document.querySelectorAll('.split-amount-input');
            const totalDisp = document.getElementById('totalAllocatedDisplay');
            const calcTotal = () => {
                let sum = 0;
                inputs.forEach(inp => sum += Logic.parseIntStrict(inp.value));
                totalDisp.textContent = Logic.formatSYP(sum);
                if (sum !== bill.amount) {
                    totalDisp.classList.add('text-danger');
                    totalDisp.title = 'مجموع الحصص لا يساوي إجمالي الفاتورة!';
                } else {
                    totalDisp.classList.remove('text-danger');
                    totalDisp.title = '';
                }
            };
            calcTotal();
            inputs.forEach(inp => inp.addEventListener('input', calcTotal));

            document.getElementById('approveSplitsForm').addEventListener('submit', async (e) => {
                e.preventDefault();
                const rows = document.querySelectorAll('#splitsTable tbody tr');
                const customSplits = [];
                let sum = 0;

                rows.forEach(tr => {
                    const contractId = tr.querySelector('[name="contract_id"]').value;
                    const tenantId = parseInt(tr.querySelector('[name="tenant_id"]').value, 10);
                    const overlapStart = tr.querySelector('[name="overlap_start"]').value;
                    const overlapEnd = tr.querySelector('[name="overlap_end"]').value;
                    const daysCount = parseInt(tr.querySelector('[name="days_count"]').value, 10);
                    const suggestedAmount = parseInt(tr.querySelector('[name="suggested_amount"]').value, 10);
                    const finalAmount = Logic.parseIntStrict(tr.querySelector('.split-amount-input').value);

                    sum += finalAmount;
                    customSplits.push({
                        contract_id: contractId ? parseInt(contractId, 10) : null,
                        tenant_id: tenantId,
                        overlap_start: overlapStart,
                        overlap_end: overlapEnd,
                        days_count: daysCount,
                        suggested_amount: suggestedAmount,
                        final_amount: finalAmount
                    });
                });

                if (sum !== bill.amount) {
                    const proceed = await UI.showConfirm(`مجموع الحصص المعتمدة (${Logic.formatSYP(sum)}) لا يطابق إجمالي الفاتورة (${Logic.formatSYP(bill.amount)}). هل تريد المتابعة على هروب هذا الفارق؟`, 'تنبيه مطابق المبالغ', 'نعم، الاعتماد رغم الفارق', 'warning');
                    if (!proceed) return;
                }

                await DB.Repos.Bills.approveSplits(billId, customSplits);
                UI.closeModal();
                await UI.showAlert('تم اعتماد وترحيل الفاتورة بنجاح.', 'تمت العملية', 'success');
                App.renderView('bills');
            });
        },

        async remove(billId) {
            if (!(await UI.showConfirm('هل أنت متأكد من حذف هذه الفاتورة نهائياً؟', 'تأكيد حذف فاتورة'))) return;
            await DB.Repos.Bills.remove(billId);
            App.renderView('bills');
        }
    },

    RenewalsView: تجديد العقود
 * - BackupView: النسخ الاحتياطي والاستعادة
 * - TestsView: الاختبارات التلقائية
 */
const App = {
    currentView: 'dashboard',

    async start() {
        UI.init();
        this.bindNavigation();

        try {
            await DB.init();
            this.renderView('dashboard');
        } catch (err) {
            UI.showSystemError(err.message);
            document.getElementById('appContent').innerHTML = '';
        }
    },

    navigateTo(view) {
        document.querySelectorAll('#navMenu .nav-link').forEach(l => {
            const isActive = l.dataset.view === view;
            l.classList.toggle('active', isActive);
            if (isActive) l.setAttribute('aria-current', 'page');
            else l.removeAttribute('aria-current');
        });
        this.renderView(view);

        const navCollapse = document.getElementById('mainNav');
        if (navCollapse && navCollapse.classList.contains('show')) {
            bootstrap.Collapse.getInstance(navCollapse)?.hide();
        }
    },

    bindNavigation() {
        const brandLink = document.getElementById('brandDashboardLink');
        if (brandLink) {
            brandLink.addEventListener('click', (e) => {
                e.preventDefault();
                this.navigateTo('dashboard');
            });
        }
        document.querySelectorAll('#navMenu .nav-link').forEach(link => {
            link.addEventListener('click', (e) => {
                e.preventDefault();
                this.navigateTo(link.dataset.view);
            });
        });
    },

    renderView(view) {
        this.currentView = view;
        const container = document.getElementById('appContent');
        const views = {
            dashboard: () => this.DashboardView.render(container),
            properties: () => this.PropertiesView.render(container),
            tenants: () => this.TenantsView.render(container),
            contracts: () => this.ContractsView.render(container),
            renewals: () => this.RenewalsView.render(container),
            backup: () => this.BackupView.render(container),
            bills: () => this.BillsView.render(container),
            statements: () => this.StatementsView.render(container),
            tests: () => this.TestsView.render(container)
        };
        if (views[view]) views[view]();
        requestAnimationFrame(() => UI.syncTableScrollRegions());
    },

    // ========================================================================
    // 0. الشاشة الرئيسية الملخصة (Dashboard)
    // ========================================================================
    DashboardView: {
        render(container) {
            const today = Logic.todayISO();

            // 1. إحصائيات العقارات والإشغال
            const allProperties = DB.Repos.Properties.getAllWithStats(today);
            const availableProps = allProperties.filter(p => p.status === 'متاح للتأجير');
            const rentedCount = availableProps.filter(p => Boolean(p.furthest_end_date)).length;
            const vacantCount = availableProps.length - rentedCount;
            const unavailableCount = allProperties.length - availableProps.length;
            const occupancyRate = availableProps.length > 0
                ? Math.round((rentedCount / availableProps.length) * 100)
                : 0;

            // 2. الذمم المالية غير المسددة وأعلى المستأجرين المدينين
            const allTenants = DB.Repos.Tenants.getAllWithStats();
            let totalUnpaidBills = 0;
            let totalUnpaidMaint = 0;
            const debtorsList = [];

            allTenants.forEach(t => {
                const unpaidSplits = DB.Repos.Statements.getTenantUtilitySplits(t.id, null, true, false);
                const unpaidMaint = DB.Repos.Maintenance.getUnpaidByTenant(t.id);
                const billsSum = unpaidSplits.reduce((s, x) => s + x.final_amount, 0);
                const maintSum = unpaidMaint.reduce((s, x) => s + x.amount, 0);
                const totalDue = billsSum + maintSum;

                totalUnpaidBills += billsSum;
                totalUnpaidMaint += maintSum;

                if (totalDue > 0) {
                    debtorsList.push({
                        tenant: t,
                        displayName: App.TenantsView.formatDisplay(t, allTenants),
                        billsSum,
                        maintSum,
                        totalDue,
                        itemsCount: unpaidSplits.length + unpaidMaint.length,
                        unpaidSplits,
                        unpaidMaint
                    });
                }
            });

            debtorsList.sort((a, b) => b.totalDue - a.totalDue);
            const topDebtors = debtorsList.slice(0, 5);
            const grandUnpaidDue = totalUnpaidBills + totalUnpaidMaint;

            // 3. العقود التي تقترب من الانتهاء (خلال 60 يوماً) أو المنتهية ولم تُجدد
            const openContracts = DB.Repos.Contracts.getOpenLatestForRenewals();
            const urgentRenewals = openContracts
                .map(c => ({ ...c, days_left: Logic.daysUntil(c.end_date) }))
                .filter(c => c.days_left <= 60)
                .slice(0, 5);

            // 4. فواتير بانتظار التدقيق والترحيل أو تتطلب إعادة احتساب
            const allBills = DB.Repos.Bills.getAllDetailed();
            const reviewBills = allBills.filter(b => b.status === 'review_required');
            const recalcBills = allBills.filter(b => b.needs_recalc === 1);
            const pendingBillsMap = new Map();
            [...reviewBills, ...recalcBills].forEach(b => pendingBillsMap.set(b.id, b));
            const pendingBills = Array.from(pendingBillsMap.values());

            container.innerHTML = `
                <!-- ترويسة الصفحة وشريط الوصول السريع -->
                <div class="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
                    <div>
                        <h4 class="mb-0 fw-bold"><i class="bi bi-speedometer2"></i> لوحة المتابعة الرئيسية</h4>
                        <div class="small text-muted">تاريخ اليوم: ${Logic.formatDateVisual(today)}</div>
                    </div>
                    <div class="d-flex flex-wrap gap-2">
                        <button class="btn btn-primary btn-sm" id="dashQuickNewContract">
                            <i class="bi bi-file-earmark-plus me-1"></i> عقد جديد
                        </button>
                        <div class="btn-group btn-group-sm">
                            <button class="btn btn-outline-secondary" id="dashQuickManualBill">
                                <i class="bi bi-receipt me-1"></i> فاتورة يدوية
                            </button>
                            <button class="btn btn-outline-secondary" id="dashQuickImportCSV" title="استيراد فواتير CSV">
                                <i class="bi bi-file-earmark-arrow-up"></i> CSV
                            </button>
                        </div>
                        <button class="btn btn-outline-secondary btn-sm" id="dashQuickAddMaint">
                            <i class="bi bi-tools me-1"></i> إضافة صيانة
                        </button>
                        <button class="btn btn-outline-secondary btn-sm" id="dashQuickStatement">
                            <i class="bi bi-journal-text me-1"></i> كشف حساب
                        </button>
                        <button class="btn btn-outline-secondary btn-sm" id="dashQuickBackup" title="تحميل نسخة احتياطية سريعة (.sqlite)">
                            <i class="bi bi-download me-1"></i> نسخة احتياطية
                        </button>
                    </div>
                </div>

                <!-- 1. بطاقات المؤشرات السريعة (KPI Cards) -->
                <div class="row g-3 mb-4">
                    <!-- بطاقة حالة العقارات والإشغال -->
                    <div class="col-12 col-lg-6">
                        <div class="card kpi-card shadow-sm h-100">
                            <div class="card-body">
                                <div class="d-flex justify-content-between align-items-start mb-2">
                                    <div>
                                        <span class="text-muted small fw-bold d-block">حالة العقارات والإشغال</span>
                                        <h3 class="mb-0 fw-bold text-primary mt-1">${occupancyRate}% <span class="fs-6 fw-normal text-muted">نسبة الإشغال</span></h3>
                                    </div>
                                    <span class="badge bg-primary-subtle text-primary border border-primary-subtle fs-6">
                                        المتاحة: ${availableProps.length}
                                    </span>
                                </div>
                                <div class="progress mb-3" style="height: 8px;" title="نسبة الإشغال ${occupancyRate}%">
                                    <div class="progress-bar bg-primary" role="progressbar" style="width: ${occupancyRate}%"></div>
                                </div>
                                <div class="row g-2 text-center small">
                                    <div class="col-4">
                                        <div class="p-2 rounded bg-body-tertiary">
                                            <div class="text-muted">مؤجرة حالياً</div>
                                            <div class="fw-bold fs-6 text-success">${rentedCount}</div>
                                        </div>
                                    </div>
                                    <div class="col-4">
                                        <div class="p-2 rounded bg-body-tertiary">
                                            <div class="text-muted">شاغرة</div>
                                            <div class="fw-bold fs-6 text-warning-emphasis">${vacantCount}</div>
                                        </div>
                                    </div>
                                    <div class="col-4">
                                        <div class="p-2 rounded bg-body-tertiary">
                                            <div class="text-muted">غير متاحة</div>
                                            <div class="fw-bold fs-6 text-secondary">${unavailableCount}</div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <!-- بطاقة الذمم المالية غير المسددة -->
                    <div class="col-12 col-lg-6">
                        <div class="card kpi-card ${grandUnpaidDue > 0 ? 'kpi-card--danger' : 'kpi-card--success'} shadow-sm h-100">
                            <div class="card-body">
                                <div class="d-flex justify-content-between align-items-start mb-2">
                                    <div>
                                        <span class="text-muted small fw-bold d-block">الذمم المالية غير المسددة</span>
                                        <h3 class="mb-0 fw-bold ${grandUnpaidDue > 0 ? 'text-danger' : 'text-success'} mt-1">
                                            ${Logic.formatSYP(grandUnpaidDue)}
                                        </h3>
                                    </div>
                                    <span class="badge ${debtorsList.length > 0 ? 'bg-danger-subtle text-danger border border-danger-subtle' : 'bg-success-subtle text-success'} fs-6">
                                        المستأجرون المدينون: ${debtorsList.length}
                                    </span>
                                </div>
                                <div class="small text-muted mb-3">إجمالي المستحقات القائمة على المستأجرين (خدمات + صيانة)</div>
                                <div class="row g-2 text-center small">
                                    <div class="col-6">
                                        <div class="p-2 rounded bg-body-tertiary">
                                            <div class="text-muted">فواتير خدمات غير مسددة</div>
                                            <div class="fw-bold fs-6 text-danger">${Logic.formatSYP(totalUnpaidBills)}</div>
                                        </div>
                                    </div>
                                    <div class="col-6">
                                        <div class="p-2 rounded bg-body-tertiary">
                                            <div class="text-muted">أعمال صيانة غير مسددة</div>
                                            <div class="fw-bold fs-6 text-danger">${Logic.formatSYP(totalUnpaidMaint)}</div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- 2. تنبيهات وإجراءات عاجلة -->
                <!-- تنبيه الفواتير المعلقة إن وجد -->
                ${pendingBills.length > 0 ? `
                    <div class="alert alert-warning shadow-sm d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
                        <div>
                            <i class="bi bi-exclamation-triangle-fill me-1"></i>
                            <strong>فواتير بانتظار التدقيق والترحيل:</strong>
                            يوجد <strong>${pendingBills.length}</strong> فاتورة تحتاج مراجعة أو إعادة احتساب
                            (${reviewBills.length > 0 ? `<span class="text-decoration-underline">${reviewBills.length} بانتظار المراجعة</span>` : ''}${reviewBills.length > 0 && recalcBills.length > 0 ? '، ' : ''}${recalcBills.length > 0 ? `<span class="text-danger fw-bold">${recalcBills.length} تتطلب إعادة احتساب لتغير العقود</span>` : ''}).
                        </div>
                        <div class="d-flex gap-2">
                            ${pendingBills.length === 1
                                ? `<button class="btn btn-sm btn-warning fw-bold" onclick="App.BillsView.openReviewModal(${pendingBills[0].id})"><i class="bi bi-eye me-1"></i> تدقيق الفاتورة الآن</button>`
                                : `<button class="btn btn-sm btn-warning fw-bold" onclick="App.navigateTo('bills')"><i class="bi bi-arrow-left-circle me-1"></i> الانتقال لشاشة التدقيق</button>`
                            }
                        </div>
                    </div>
                ` : ''}

                <div class="row g-3">
                    <!-- عقود تقترب من الانتهاء أو منتهية -->
                    <div class="col-12 col-xl-6">
                        <div class="card shadow-sm h-100">
                            <div class="card-header bg-transparent py-2 px-3 d-flex justify-content-between align-items-center">
                                <span class="fw-bold"><i class="bi bi-calendar-x text-warning me-1"></i> عقود تقترب من الانتهاء أو منتهية (60 يوماً)</span>
                                <button class="btn btn-link btn-sm text-decoration-none p-0" onclick="App.navigateTo('renewals')">عرض الكل <i class="bi bi-chevron-left"></i></button>
                            </div>
                            <div class="table-responsive">
                                <table class="table table-hover align-middle mb-0 small">
                                    <thead class="table-light">
                                        <tr>
                                            <th>العقار</th>
                                            <th>المستأجر</th>
                                            <th>الانتهاء</th>
                                            <th>إجراء سريع</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        ${urgentRenewals.map(c => {
                                            const diff = c.days_left;
                                            const badge = diff < 0
                                                ? `<span class="badge bg-danger">منتهي منذ ${Math.abs(diff)} يوم</span>`
                                                : `<span class="badge bg-warning text-dark">باقي ${diff} يوم</span>`;

                                            const tenantObj = DB.Repos.Tenants.getById(c.tenant_id);
                                            const fullName = `${c.first_name} ${c.father_name} ${c.last_name}`.trim().replace(/\s+/g, ' ');
                                            const openRels = DB.Repos.Statements.getOpenRelationsForTenant(c.tenant_id);
                                            const matchingRel = openRels.find(r => r.property_id === c.property_id);
                                            const totalReceivedDeposit = matchingRel ? matchingRel.total_deposit : c.deposit;
                                            const defaultDeposit = Math.max(0, c.monthly_rent - totalReceivedDeposit);

                                            const presetJson = JSON.stringify({
                                                property_id: c.property_id,
                                                tenant_id: c.tenant_id,
                                                start_date: Logic.addDaysISO(c.end_date, 1),
                                                months: c.months,
                                                monthly_rent: c.monthly_rent,
                                                deposit: defaultDeposit
                                            });

                                            const msgDataJson = JSON.stringify({
                                                prop_desc: c.prop_desc,
                                                tenant_name: fullName,
                                                gender: tenantObj?.gender || 'ذكر',
                                                end_date: c.end_date,
                                                monthly_rent: c.monthly_rent,
                                                months: c.months,
                                                received_deposit: totalReceivedDeposit,
                                                default_deposit: defaultDeposit
                                            });

                                            return `
                                                <tr>
                                                    <td class="fw-bold">${c.prop_desc}</td>
                                                    <td>${fullName}</td>
                                                    <td>
                                                        <div>${Logic.formatDateVisual(c.end_date)}</div>
                                                        ${badge}
                                                    </td>
                                                    <td class="text-nowrap">
                                                        <button class="btn btn-sm btn-success me-1" onclick='App.RenewalsView.openRenewalMessageModal(${msgDataJson})' title="رسالة التجديد"><i class="bi bi-whatsapp"></i></button>
                                                        <button class="btn btn-sm btn-primary" onclick='App.ContractsView.openCreateForm(${presetJson})' title="تجديد بعقد جديد"><i class="bi bi-arrow-repeat"></i></button>
                                                    </td>
                                                </tr>
                                            `;
                                        }).join('') || '<tr><td colspan="4" class="text-center text-muted py-4">لا توجد عقود منتهية أو تنتهي خلال 60 يوماً</td></tr>'}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>

                    <!-- مستأجرون عليهم ذمم متراكمة -->
                    <div class="col-12 col-xl-6">
                        <div class="card shadow-sm h-100">
                            <div class="card-header bg-transparent py-2 px-3 d-flex justify-content-between align-items-center">
                                <span class="fw-bold"><i class="bi bi-cash-coin text-danger me-1"></i> أعلى المستأجرين من حيث الذمم غير المسددة</span>
                                <button class="btn btn-link btn-sm text-decoration-none p-0" onclick="App.navigateTo('statements')">كشوف الحساب <i class="bi bi-chevron-left"></i></button>
                            </div>
                            <div class="table-responsive">
                                <table class="table table-hover align-middle mb-0 small">
                                    <thead class="table-light">
                                        <tr>
                                            <th>المستأجر</th>
                                            <th>التفصيل</th>
                                            <th>الإجمالي المستحق</th>
                                            <th>إجراء سريع</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        ${topDebtors.map(d => `
                                            <tr>
                                                <td class="fw-bold">${d.displayName}</td>
                                                <td class="text-muted">
                                                    ${d.billsSum > 0 ? `<div>فواتير: ${Logic.formatSYP(d.billsSum)}</div>` : ''}
                                                    ${d.maintSum > 0 ? `<div>صيانة: ${Logic.formatSYP(d.maintSum)}</div>` : ''}
                                                </td>
                                                <td class="fw-bold text-danger">${Logic.formatSYP(d.totalDue)}</td>
                                                <td class="text-nowrap">
                                                    <button class="btn btn-sm btn-outline-primary me-1" onclick="App.DashboardView.openTenantStatement(${d.tenant.id}, 'unpaid_utilities')" title="فتح كشف المستحقات"><i class="bi bi-journal-text"></i></button>
                                                    <button class="btn btn-sm btn-success" onclick="App.DashboardView.copyDebtorWhatsApp(${d.tenant.id})" title="نسخ رسالة المطالبة لواتساب"><i class="bi bi-whatsapp"></i></button>
                                                </td>
                                            </tr>
                                        `).join('') || '<tr><td colspan="4" class="text-center text-success py-4 fw-bold"><i class="bi bi-check-circle me-1"></i> لا توجد أي ذمم غير مسددة على المستأجرين!</td></tr>'}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                </div>
            `;

            // ربط أزرار الوصول السريع
            document.getElementById('dashQuickNewContract').addEventListener('click', () => App.ContractsView.openCreateForm());
            document.getElementById('dashQuickManualBill').addEventListener('click', () => App.BillsView.openManualForm());
            document.getElementById('dashQuickImportCSV').addEventListener('click', () => App.BillsView.openImportModal());
            document.getElementById('dashQuickAddMaint').addEventListener('click', () => App.StatementsView.openAddMaintenanceModal(''));
            document.getElementById('dashQuickStatement').addEventListener('click', () => App.navigateTo('statements'));
            document.getElementById('dashQuickBackup').addEventListener('click', () => DB.exportFile());
        },

        openTenantStatement(tenantId, statementType = 'comprehensive') {
            App.StatementsView.state.tenantId = String(tenantId);
            App.StatementsView.state.propertyId = 'all';
            App.StatementsView.state.statementType = statementType;
            App.navigateTo('statements');
        },

        async copyDebtorWhatsApp(tenantId) {
            const tenant = DB.Repos.Tenants.getById(tenantId);
            if (!tenant) return;
            const unpaidSplits = DB.Repos.Statements.getTenantUtilitySplits(tenant.id, null, true, false);
            const unpaidMaint = DB.Repos.Maintenance.getUnpaidByTenant(tenant.id);
            const waText = Logic.buildUnpaidClaimText(tenant, unpaidSplits, unpaidMaint, true);
            const ok = await Logic.copyPlainTextToClipboard(waText);
            if (ok) {
                await UI.showAlert('تم نسخ رسالة المطالبة المهيأة لواتساب (بخط أحادي المسافة ```) بنجاح!', 'تم النسخ لواتساب', 'success');
            } else {
                await UI.showAlert('تعذر النسخ التلقائي، يرجى فتح كشف حساب المستأجر ونسخ الرسالة يدوياً.', 'تنبيه', 'warning');
            }
        }
    },

    // ========================================================================
    // 1. وحدة العقارات والمناطق والعدادات
    // ========================================================================
    PropertiesView: {
        render(container) {
            const today = Logic.todayISO();
            const regions = DB.Repos.Regions.getAll();
            const properties = DB.Repos.Properties.getAllWithStats(today);

            container.innerHTML = `
                <div class="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
                    <h4 class="mb-0"><i class="bi bi-house-door me-1"></i> العقارات والمناطق</h4>
                    <div class="d-flex flex-wrap gap-2">
                        <button class="btn btn-outline-secondary btn-sm" id="btnCopyPropTable"><i class="bi bi-clipboard-check me-1"></i> نسخ الجدول</button>
                        <button class="btn btn-outline-primary btn-sm" id="btnManageRegions"><i class="bi bi-geo-alt me-1"></i> المناطق (${regions.length})</button>
                        <button class="btn btn-primary btn-sm" id="btnAddProperty"><i class="bi bi-plus-lg me-1"></i> إضافة عقار</button>
                    </div>
                </div>

                <div class="row g-2 mb-3 filter-bar">
                    <div class="col-12 col-md-7">
                        <input type="text" class="form-control" id="propSearch" placeholder="بحث ذكي في العقارات (الوصف، الرقم الحكومي، المنطقة، العداد)...">
                    </div>
                    <div class="col-12 col-md-5">
                        <select class="form-select" id="propOccupancyFilter">
                            <option value="default" selected>الكل (باستثناء غير المتاحة افتراضياً)</option>
                            <option value="rented">العقارات المؤجرة فقط</option>
                            <option value="vacant">العقارات الشاغرة فقط</option>
                            <option value="unavailable">العقارات غير المتاحة فقط</option>
                            <option value="all_absolute">جميع العقارات (بما فيها غير المتاحة)</option>
                        </select>
                    </div>
                </div>

                <div class="table-responsive shadow-sm rounded">
                    <table class="table table-hover align-middle border mb-0" id="propertiesTable">
                        <thead class="table-light">
                            <tr>
                                <th>الوصف</th>
                                <th>الرقم الحكومي</th>
                                <th>المنطقة</th>
                                <th>النوع</th>
                                <th>حالة الإتاحة</th>
                                <th>الإشغال</th>
                                <th>العدادات</th>
                                <th>إجراءات</th>
                            </tr>
                        </thead>
                        <tbody id="propTableBody"></tbody>
                    </table>
                </div>
            `;

            const renderRows = () => {
                const filterText = document.getElementById('propSearch').value;
                const occFilter = document.getElementById('propOccupancyFilter').value;
                const tbody = document.getElementById('propTableBody');

                let list = properties.filter(p => {
                    const isRented = Boolean(p.furthest_end_date);
                    if (occFilter === 'default' && p.status === 'غير متاح') return false;
                    if (occFilter === 'rented' && !isRented) return false;
                    if (occFilter === 'vacant' && (isRented || p.status === 'غير متاح')) return false;
                    if (occFilter === 'unavailable' && p.status !== 'غير متاح') return false;

                    const meters = DB.Repos.Meters.getByProperty(p.id);
                    const meterText = meters.map(m => `${m.meter_type} ${m.meter_number}`).join(' ');
                    return Logic.smartMatch(`${p.description} ${p.gov_number || ''} ${p.region_name} ${p.prop_type} ${p.status} ${meterText}`, filterText);
                });

                if (occFilter === 'rented') {
                    list.sort((a, b) => (a.furthest_end_date || '9999-12-31').localeCompare(b.furthest_end_date || '9999-12-31'));
                }

                if (list.length === 0) {
                    tbody.innerHTML = '<tr><td colspan="8" class="text-center text-muted py-4">لا توجد عقارات مطابقة</td></tr>';
                    return;
                }

                tbody.innerHTML = list.map(p => {
                    const meters = DB.Repos.Meters.getByProperty(p.id);
                    const badges = meters.map(m => `<span class="badge bg-secondary me-1">${m.meter_type}: ${m.meter_number}</span>`).join('');
                    const safeDesc = Logic.escapeAttr(p.description);

                    const availBadge = p.status === 'متاح للتأجير'
                        ? `<span class="badge bg-success">متاح للتأجير</span>`
                        : `<span class="badge bg-danger">غير متاح</span>`;

                    const occBadge = p.furthest_end_date
                        ? `<span class="badge bg-primary">مؤجر</span> <span class="small text-muted">(${Logic.formatDateVisual(p.furthest_end_date)})</span>`
                        : `<span class="badge bg-warning text-dark">شاغر</span>`;

                    const deleteBtn = p.total_contracts_count === 0
                        ? `<button class="btn btn-sm btn-outline-danger" onclick="App.PropertiesView.remove(${p.id}, '${safeDesc}')" title="حذف العقار"><i class="bi bi-trash"></i></button>`
                        : '';

                    return `
                        <tr>
                            <td class="fw-bold">${p.description}</td>
                            <td>${p.gov_number || '-'}</td>
                            <td>${p.region_name}</td>
                            <td>${p.prop_type}</td>
                            <td>${availBadge}</td>
                            <td>${occBadge}</td>
                            <td>${badges || '<span class="text-muted small">لا يوجد</span>'}</td>
                            <td class="text-nowrap">
                                <button class="btn btn-sm btn-outline-info me-1" onclick="App.PropertiesView.openMetersModal(${p.id}, '${safeDesc}')"><i class="bi bi-speedometer2"></i> العدادات</button>
                                <button class="btn btn-sm btn-outline-secondary me-1" onclick="App.PropertiesView.openForm(${p.id})"><i class="bi bi-pencil"></i> تعديل</button>
                                ${deleteBtn}
                            </td>
                        </tr>
                    `;
                }).join('');
            };

            renderRows();
            document.getElementById('propSearch').addEventListener('input', renderRows);
            document.getElementById('propOccupancyFilter').addEventListener('change', renderRows);
            document.getElementById('btnCopyPropTable').addEventListener('click', () => UI.copyTable('propertiesTable'));
            document.getElementById('btnManageRegions').addEventListener('click', () => this.openRegionsModal());
            document.getElementById('btnAddProperty').addEventListener('click', async () => {
                if (regions.length === 0) {
                    await UI.showAlert('يرجى إضافة منطقة واحدة على الأقل قبل إضافة عقار.', 'تنبيه', 'warning');
                    this.openRegionsModal();
                    return;
                }
                this.openForm();
            });
        },

        async remove(propId, propDesc) {
            if (DB.Repos.Properties.contractsCount(propId) > 0) {
                await UI.showAlert('لا يمكن حذف هذا العقار لوجود عقود إيجار مرتبطة به.');
                return;
            }
            if (!(await UI.showConfirm(`هل أنت متأكد من حذف العقار "${propDesc}" نهائياً؟`, 'تأكيد حذف عقار'))) return;
            await DB.Repos.Properties.remove(propId);
            App.renderView('properties');
        },

        openForm(propId = null) {
            const regions = DB.Repos.Regions.getAll();
            const prop = propId ? DB.Repos.Properties.getById(propId) : null;

            UI.openModal(prop ? 'تعديل عقار' : 'إضافة عقار جديد', `
                <form id="propForm">
                    <div class="mb-3">
                        <label class="form-label">وصف العقار *</label>
                        <input type="text" class="form-control" id="pDesc" value="${prop ? prop.description : ''}" required>
                    </div>
                    <div class="row">
                        <div class="col-12 col-md-6 mb-3">
                            <label class="form-label">رقم العقار الحكومي (اختياري)</label>
                            <input type="text" class="form-control" id="pGov" value="${prop?.gov_number || ''}">
                        </div>
                        <div class="col-12 col-md-6 mb-3">
                            <label class="form-label">المنطقة *</label>
                            <select class="form-select" id="pRegion" required>
                                <option value="" ${!prop ? 'selected' : ''} disabled>-- اختر المنطقة --</option>
                                ${regions.map(r => `<option value="${r.id}" ${prop?.region_id === r.id ? 'selected' : ''}>${r.name}</option>`).join('')}
                            </select>
                        </div>
                    </div>
                    <div class="row">
                        <div class="col-12 col-md-6 mb-3">
                            <label class="form-label">نوع العقار *</label>
                            <select class="form-select" id="pType" required>
                                <option value="" ${!prop ? 'selected' : ''} disabled>-- اختر النوع --</option>
                                <option value="سكني" ${prop?.prop_type === 'سكني' ? 'selected' : ''}>سكني</option>
                                <option value="تجاري" ${prop?.prop_type === 'تجاري' ? 'selected' : ''}>تجاري</option>
                            </select>
                        </div>
                        <div class="col-12 col-md-6 mb-3">
                            <label class="form-label">حالة الإتاحة *</label>
                            <select class="form-select" id="pStatus" required>
                                <option value="متاح للتأجير" ${!prop || prop?.status === 'متاح للتأجير' ? 'selected' : ''}>متاح للتأجير</option>
                                <option value="غير متاح" ${prop?.status === 'غير متاح' ? 'selected' : ''}>غير متاح</option>
                            </select>
                        </div>
                    </div>
                    <div class="text-end">
                        <button type="submit" class="btn btn-primary"><i class="bi bi-check-lg me-1"></i> حفظ العقار</button>
                    </div>
                </form>
            `);

            document.getElementById('propForm').addEventListener('submit', async (e) => {
                e.preventDefault();
                const data = {
                    description: document.getElementById('pDesc').value.trim(),
                    gov_number: document.getElementById('pGov').value.trim(),
                    region_id: parseInt(document.getElementById('pRegion').value, 10),
                    prop_type: document.getElementById('pType').value,
                    status: document.getElementById('pStatus').value
                };

                if (!data.region_id || !data.prop_type || !data.status) {
                    await UI.showAlert('يرجى تعبئة جميع الحقول الإلزامية.');
                    return;
                }

                if (DB.Repos.Properties.findByDescription(data.description, propId || -1).length > 0) {
                    const proceed = await UI.showConfirm('يوجد عقار آخر بنفس الوصف تماماً. هل تريد المتابعة وحفظ العقار؟', 'تنبيه تطابق الوصف', 'نعم، حفظ', 'warning');
                    if (!proceed) return;
                }

                if (prop && data.status === 'غير متاح' && DB.Repos.Properties.hasActiveContracts(prop.id, Logic.todayISO())) {
                    await UI.showAlert('لا يمكن تغيير حالة العقار إلى "غير متاح" لوجود عقد إيجار قائم عليه.');
                    return;
                }

                await DB.Repos.Properties.save(data, propId);
                UI.closeModal();
                App.renderView('properties');
            });
        },

        // ---- إدارة المناطق ----
        openRegionsModal() {
            const regions = DB.Repos.Regions.getAll();
            UI.openModal('إدارة المناطق', `
                <form id="addRegionForm" class="d-flex gap-2 mb-3">
                    <input type="text" class="form-control" id="newRegionName" placeholder="اسم المنطقة الجديدة..." required>
                    <button type="submit" class="btn btn-primary text-nowrap"><i class="bi bi-plus-lg"></i> إضافة</button>
                </form>
                <ul class="list-group">
                    ${regions.map(r => `
                        <li class="list-group-item d-flex justify-content-between align-items-center gap-2">
                            <span class="fw-semibold">${r.name}</span>
                            <div class="d-flex gap-1">
                                <button class="btn btn-sm btn-outline-secondary" onclick="App.PropertiesView.editRegion(${r.id}, '${Logic.escapeAttr(r.name)}')" title="تعديل الاسم"><i class="bi bi-pencil"></i></button>
                                <button class="btn btn-sm btn-outline-danger" onclick="App.PropertiesView.deleteRegion(${r.id})" title="حذف"><i class="bi bi-trash"></i></button>
                            </div>
                        </li>
                    `).join('') || '<li class="list-group-item text-muted text-center">لا توجد مناطق مضافة</li>'}
                </ul>
            `);

            document.getElementById('addRegionForm').addEventListener('submit', async (e) => {
                e.preventDefault();
                const name = document.getElementById('newRegionName').value.trim();
                if (!name) return;
                try {
                    await DB.Repos.Regions.add(name);
                    this.openRegionsModal();
                    if (App.currentView === 'properties') App.renderView('properties');
                } catch (_) {
                    await UI.showAlert('هذه المنطقة موجودة مسبقاً.');
                }
            });
        },

        editRegion(id, currentName) {
            UI.openModal('تعديل اسم المنطقة', `
                <form id="editRegionForm">
                    <div class="mb-3">
                        <label class="form-label">اسم المنطقة *</label>
                        <input type="text" class="form-control" id="editRegionInput" value="${currentName}" required>
                    </div>
                    <div class="d-flex justify-content-end gap-2">
                        <button type="button" class="btn btn-secondary" onclick="App.PropertiesView.openRegionsModal()">رجوع</button>
                        <button type="submit" class="btn btn-primary"><i class="bi bi-check-lg me-1"></i> حفظ التعديل</button>
                    </div>
                </form>
            `);

            document.getElementById('editRegionForm').addEventListener('submit', async (e) => {
                e.preventDefault();
                const newName = document.getElementById('editRegionInput').value.trim();
                if (!newName) return;
                try {
                    await DB.Repos.Regions.update(id, newName);
                    this.openRegionsModal();
                    if (App.currentView === 'properties') App.renderView('properties');
                } catch (_) {
                    await UI.showAlert('يوجد منطقة أخرى بنفس هذا الاسم.');
                }
            });
        },

        async deleteRegion(id) {
            try {
                await DB.Repos.Regions.remove(id);
                this.openRegionsModal();
                if (App.currentView === 'properties') App.renderView('properties');
            } catch (_) {
                await UI.showAlert('لا يمكن حذف المنطقة لوجود عقارات مرتبطة بها.');
            }
        },

        // ---- إدارة العدادات ----
        openMetersModal(propId, propDesc) {
            const meters = DB.Repos.Meters.getByProperty(propId);
            const safeDesc = Logic.escapeAttr(propDesc);

            UI.openModal(`عدادات العقار: ${propDesc}`, `
                <form id="addMeterForm" class="row g-2 mb-3">
                    <div class="col-6 col-md-3">
                        <select class="form-select" id="mType" required>
                            <option value="" selected disabled>-- النوع --</option>
                            <option value="ماء">ماء</option>
                            <option value="كهرباء">كهرباء</option>
                        </select>
                    </div>
                    <div class="col-6 col-md-4">
                        <input type="text" class="form-control" id="mNum" placeholder="رقم العداد *" required>
                    </div>
                    <div class="col-8 col-md-3">
                        <input type="text" class="form-control" id="mNote" placeholder="ملاحظة">
                    </div>
                    <div class="col-4 col-md-2">
                        <button type="submit" class="btn btn-primary w-100"><i class="bi bi-plus-lg"></i> إضافة</button>
                    </div>
                </form>
                <div class="table-responsive">
                    <table class="table table-sm border mb-0">
                        <thead><tr><th>النوع</th><th>رقم العداد</th><th>ملاحظة</th><th>حذف</th></tr></thead>
                        <tbody>
                            ${meters.map(m => `
                                <tr>
                                    <td>${m.meter_type}</td>
                                    <td class="fw-bold">${m.meter_number}</td>
                                    <td>${m.note || '-'}</td>
                                    <td><button class="btn btn-sm btn-outline-danger" onclick="App.PropertiesView.deleteMeter(${m.id}, ${propId}, '${safeDesc}')"><i class="bi bi-trash"></i></button></td>
                                </tr>
                            `).join('') || '<tr><td colspan="4" class="text-center text-muted">لا توجد عدادات مسجلة</td></tr>'}
                        </tbody>
                    </table>
                </div>
            `);

            document.getElementById('addMeterForm').addEventListener('submit', async (e) => {
                e.preventDefault();
                const mType = document.getElementById('mType').value;
                const mNum = Logic.normalizeDigits(document.getElementById('mNum').value).trim();
                const mNote = document.getElementById('mNote').value.trim();
                if (!mType) return;
                try {
                    await DB.Repos.Meters.add(propId, mType, mNum, mNote);
                    this.openMetersModal(propId, propDesc);
                    App.renderView('properties');
                } catch (_) {
                    await UI.showAlert('رقم العداد هذا مسجل مسبقاً لنفس النوع (ماء/كهرباء).');
                }
            });
        },

        async deleteMeter(meterId, propId, propDesc) {
            if (!(await UI.showConfirm('هل تريد حذف هذا العداد؟', 'تأكيد حذف عداد'))) return;
            await DB.Repos.Meters.remove(meterId);
            this.openMetersModal(propId, propDesc);
            App.renderView('properties');
        }
    },

    // ========================================================================
    // 2. وحدة المستأجرين
    // ========================================================================
    TenantsView: {
        formatDisplay(t, allTenants) {
            const triName = `${t.first_name} ${t.father_name} ${t.last_name}`;
            const dup = allTenants.filter(x => `${x.first_name} ${x.father_name} ${x.last_name}` === triName).length > 1;
            return dup ? `${triName} (${t.national_id})` : triName;
        },

        render(container) {
            const tenants = DB.Repos.Tenants.getAllWithStats();

            container.innerHTML = `
                <div class="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
                    <h4 class="mb-0"><i class="bi bi-people me-1"></i> المستأجرون</h4>
                    <div class="d-flex gap-2">
                        <button class="btn btn-outline-secondary btn-sm" id="btnCopyTenantsTable"><i class="bi bi-clipboard-check me-1"></i> نسخ الجدول</button>
                        <button class="btn btn-primary btn-sm" id="btnAddTenant"><i class="bi bi-person-plus me-1"></i> إضافة مستأجر</button>
                    </div>
                </div>
                <div class="row g-2 mb-3 filter-bar">
                    <div class="col-12 col-md-8">
                        <input type="text" class="form-control" id="tenantSearch" placeholder="بحث ذكي بالاسم الثلاثي، الرقم الوطني، الهاتف...">
                    </div>
                    <div class="col-12 col-md-4">
                        <select class="form-select" id="tenantStatusFilter">
                            <option value="active" selected>المستأجرون النشطون فقط (افتراضي)</option>
                            <option value="inactive">المستأجرون غير النشطين فقط</option>
                            <option value="all">جميع المستأجرين (الكل)</option>
                        </select>
                    </div>
                </div>
                <div class="table-responsive shadow-sm rounded">
                    <table class="table table-hover align-middle border mb-0" id="tenantsTable">
                        <thead class="table-light">
                            <tr>
                                <th>الاسم الثلاثي</th>
                                <th>الرقم الوطني</th>
                                <th>اسم الأم</th>
                                <th>الهاتف</th>
                                <th>الحالة</th>
                                <th>إجراءات</th>
                            </tr>
                        </thead>
                        <tbody id="tenantTableBody"></tbody>
                    </table>
                </div>
            `;

            const renderRows = () => {
                const filter = document.getElementById('tenantSearch').value;
                const statusFilter = document.getElementById('tenantStatusFilter').value;
                const tbody = document.getElementById('tenantTableBody');
                const filtered = tenants.filter(t => {
                    if (statusFilter === 'active' && t.status !== 'نشط') return false;
                    if (statusFilter === 'inactive' && t.status !== 'غير نشط') return false;
                    return Logic.smartMatch(`${t.first_name} ${t.father_name} ${t.last_name} ${t.mother_name} ${t.national_id} ${t.phone || ''}`, filter);
                });

                if (filtered.length === 0) {
                    tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted py-4">لا يوجد مستأجرون مطابقون</td></tr>';
                    return;
                }

                tbody.innerHTML = filtered.map(t => {
                    const displayName = this.formatDisplay(t, tenants);
                    const deleteBtn = t.contracts_count === 0
                        ? `<button class="btn btn-sm btn-outline-danger" onclick="App.TenantsView.remove(${t.id}, '${Logic.escapeAttr(displayName)}')" title="حذف المستأجر"><i class="bi bi-trash"></i></button>`
                        : '';

                    return `
                        <tr>
                            <td class="fw-bold">${displayName}</td>
                            <td>${t.national_id}</td>
                            <td>${t.mother_name}</td>
                            <td>${t.phone || '-'}</td>
                            <td><span class="badge ${t.status === 'نشط' ? 'bg-success' : 'bg-secondary'}">${t.status}</span></td>
                            <td class="text-nowrap">
                                <button class="btn btn-sm btn-outline-secondary me-1" onclick="App.TenantsView.openForm(${t.id})"><i class="bi bi-pencil"></i> تعديل</button>
                                ${deleteBtn}
                            </td>
                        </tr>
                    `;
                }).join('');
            };

            renderRows();
            document.getElementById('tenantSearch').addEventListener('input', () => renderRows());
            document.getElementById('tenantStatusFilter').addEventListener('change', () => renderRows());
            document.getElementById('btnCopyTenantsTable').addEventListener('click', () => UI.copyTable('tenantsTable'));
            document.getElementById('btnAddTenant').addEventListener('click', () => this.openForm());
        },

        async remove(tenantId, displayName) {
            if (DB.Repos.Tenants.contractsCount(tenantId) > 0) {
                await UI.showAlert('لا يمكن حذف هذا المستأجر لوجود عقود إيجار مرتبطة باسمه.');
                return;
            }
            if (!(await UI.showConfirm(`هل أنت متأكد من حذف المستأجر "${displayName}" نهائياً؟`, 'تأكيد حذف مستأجر'))) return;
            await DB.Repos.Tenants.remove(tenantId);
            App.renderView('tenants');
        },

        openForm(tenantId = null) {
            const t = tenantId ? DB.Repos.Tenants.getById(tenantId) : null;
            UI.openModal(t ? 'تعديل بيانات مستأجر' : 'إضافة مستأجر جديد', `
                <form id="tenantForm">
                    <div class="row">
                        <div class="col-12 col-md-6 mb-2">
                            <label class="form-label">الرقم الوطني *</label>
                            <input type="text" class="form-control" id="tNatId" value="${t?.national_id || ''}" required>
                        </div>
                        <div class="col-6 col-md-3 mb-2">
                            <label class="form-label">الجنس *</label>
                            <select class="form-select" id="tGender" required>
                                <option value="" ${!t ? 'selected' : ''} disabled>-- اختر --</option>
                                <option value="ذكر" ${t?.gender === 'ذكر' ? 'selected' : ''}>ذكر</option>
                                <option value="أنثى" ${t?.gender === 'أنثى' ? 'selected' : ''}>أنثى</option>
                            </select>
                        </div>
                        <div class="col-6 col-md-3 mb-2">
                            <label class="form-label">الحالة *</label>
                            <select class="form-select" id="tStatus" required>
                                <option value="" ${!t ? 'selected' : ''} disabled>-- اختر --</option>
                                <option value="نشط" ${t?.status === 'نشط' ? 'selected' : ''}>نشط</option>
                                <option value="غير نشط" ${t?.status === 'غير نشط' ? 'selected' : ''}>غير نشط</option>
                            </select>
                        </div>
                    </div>
                    <div class="row">
                        <div class="col-6 col-md-3 mb-2">
                            <label class="form-label">الاسم الأول *</label>
                            <input type="text" class="form-control" id="tFirst" value="${t?.first_name || ''}" required>
                        </div>
                        <div class="col-6 col-md-3 mb-2">
                            <label class="form-label">اسم الأب *</label>
                            <input type="text" class="form-control" id="tFather" value="${t?.father_name || ''}" required>
                        </div>
                        <div class="col-6 col-md-3 mb-2">
                            <label class="form-label">اسم العائلة *</label>
                            <input type="text" class="form-control" id="tLast" value="${t?.last_name || ''}" required>
                        </div>
                        <div class="col-6 col-md-3 mb-2">
                            <label class="form-label">اسم الأم *</label>
                            <input type="text" class="form-control" id="tMother" value="${t?.mother_name || ''}" required>
                        </div>
                    </div>
                    <div class="row">
                        <div class="col-12 col-md-4 mb-2">
                            <label class="form-label">مكان الولادة</label>
                            <input type="text" class="form-control" id="tBirthPlace" value="${t?.birth_place || ''}">
                        </div>
                        <div class="col-6 col-md-4 mb-2">
                            <label class="form-label">تاريخ الولادة</label>
                            <input type="date" class="form-control" id="tBirthDate" value="${t?.birth_date || ''}">
                        </div>
                        <div class="col-6 col-md-4 mb-2">
                            <label class="form-label">الهاتف</label>
                            <input type="text" class="form-control" id="tPhone" value="${t?.phone || ''}">
                        </div>
                    </div>
                    <div class="row">
                        <div class="col-6 col-md-4 mb-2">
                            <label class="form-label">القيد</label>
                            <input type="text" class="form-control" id="tRegistry" value="${t?.registry_no || ''}">
                        </div>
                        <div class="col-6 col-md-4 mb-2">
                            <label class="form-label">تاريخ المنح</label>
                            <input type="date" class="form-control" id="tGrantDate" value="${t?.grant_date || ''}">
                        </div>
                        <div class="col-12 col-md-4 mb-2">
                            <label class="form-label">الأمانة</label>
                            <input type="text" class="form-control" id="tSecretariat" value="${t?.secretariat || ''}">
                        </div>
                    </div>
                    <div class="mb-3">
                        <label class="form-label">ملاحظات</label>
                        <textarea class="form-control" id="tNotes" rows="2">${t?.notes || ''}</textarea>
                    </div>
                    <div class="text-end">
                        <button type="submit" class="btn btn-primary"><i class="bi bi-check-lg me-1"></i> حفظ المستأجر</button>
                    </div>
                </form>
            `);

            document.getElementById('tenantForm').addEventListener('submit', async (e) => {
                e.preventDefault();
                const gender = document.getElementById('tGender').value;
                const status = document.getElementById('tStatus').value;
                if (!gender || !status) {
                    await UI.showAlert('يرجى اختيار الجنس والحالة.');
                    return;
                }
                if (t && status === 'غير نشط' && DB.Repos.Tenants.hasOpenRelations(t.id)) {
                    await UI.showAlert('لا يمكن تحويل حالة المستأجر إلى "غير نشط" لوجود علاقة إيجارية مفتوحة أو عقد قائم له.');
                    return;
                }

                const params = [
                    Logic.normalizeDigits(document.getElementById('tNatId').value).trim(),
                    document.getElementById('tFirst').value.trim(),
                    document.getElementById('tLast').value.trim(),
                    document.getElementById('tFather').value.trim(),
                    document.getElementById('tMother').value.trim(),
                    gender,
                    document.getElementById('tBirthPlace').value.trim(),
                    document.getElementById('tBirthDate').value,
                    document.getElementById('tRegistry').value.trim(),
                    document.getElementById('tGrantDate').value,
                    document.getElementById('tSecretariat').value.trim(),
                    Logic.normalizeDigits(document.getElementById('tPhone').value).trim(),
                    document.getElementById('tNotes').value.trim(),
                    status
                ];

                try {
                    await DB.Repos.Tenants.save(params, tenantId);
                    UI.closeModal();
                    App.renderView('tenants');
                } catch (_) {
                    await UI.showAlert('الرقم الوطني مسجل مسبقاً لمستأجر آخر.');
                }
            });
        }
    },

    // ========================================================================
    // 3. وحدة العقود والأرشيف
    // ========================================================================
    ContractsView: {
        render(container) {
            const today = Logic.todayISO();
            const contracts = DB.Repos.Contracts.getAllDetailed();

            container.innerHTML = `
                <div class="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
                    <h4 class="mb-0"><i class="bi bi-file-earmark-text me-1"></i> العقود والأرشيف</h4>
                    <div class="d-flex gap-2">
                        <button class="btn btn-outline-secondary btn-sm" id="btnCopyContractsTable"><i class="bi bi-clipboard-check me-1"></i> نسخ الجدول</button>
                        <button class="btn btn-primary btn-sm" id="btnAddContract"><i class="bi bi-plus-lg me-1"></i> عقد جديد</button>
                    </div>
                </div>
                <div class="row g-2 mb-3 filter-bar">
                    <div class="col-12 col-md-7">
                        <input type="text" class="form-control" id="contractSearch" placeholder="بحث بالعقار أو اسم المستأجر أو الرقم الوطني...">
                    </div>
                    <div class="col-12 col-md-5">
                        <select class="form-select" id="contractStatusFilter">
                            <option value="active_default" selected>العقود الحالية والأخيرة فقط (إخفاء الأرشيف والمُصفّاة)</option>
                            <option value="active_only">العقود القائمة فقط</option>
                            <option value="expired_recent">العقود المنتهية الأخيرة (غير المُصفّاة) فقط</option>
                            <option value="settled_only">العقود المُصفّاة فقط</option>
                            <option value="archived">العقود المؤرشفة القديمة والمُصفّاة</option>
                            <option value="all">جميع العقود (النشطة والأرشيف والمُصفّاة معاً)</option>
                        </select>
                    </div>
                </div>
                <div class="table-responsive shadow-sm rounded">
                    <table class="table table-hover align-middle border mb-0" id="contractsTable">
                        <thead class="table-light">
                            <tr>
                                <th>العقار</th>
                                <th>المستأجر</th>
                                <th>البداية</th>
                                <th>النهاية</th>
                                <th>المدة</th>
                                <th>الإيجار الشهري</th>
                                <th>الإجمالي</th>
                                <th>التأمين</th>
                                <th>الحالة والنوع</th>
                                <th>إجراءات</th>
                            </tr>
                        </thead>
                        <tbody id="contractTableBody"></tbody>
                    </table>
                </div>
            `;

            const renderRows = () => {
                const filter = document.getElementById('contractSearch').value;
                const statusFilter = document.getElementById('contractStatusFilter').value;
                const tbody = document.getElementById('contractTableBody');

                const filtered = contracts.filter(c => {
                    const st = Logic.getContractStatus(c, today);
                    const isLatest = (c.id === c.latest_contract_id);
                    const isSettled = (c.rel_status === 'مُصفّاة' || st === 'مُصفّى');

                    if (statusFilter === 'active_default' && (!isLatest || isSettled)) return false;
                    if (statusFilter === 'active_only' && st !== 'قائم') return false;
                    if (statusFilter === 'expired_recent' && !(st === 'منتهي' && isLatest && !isSettled)) return false;
                    if (statusFilter === 'settled_only' && !isSettled) return false;
                    if (statusFilter === 'archived' && (isLatest && !isSettled)) return false;

                    return Logic.smartMatch(`${c.prop_desc} ${c.first_name} ${c.father_name} ${c.last_name} ${c.national_id}`, filter);
                });

                if (filtered.length === 0) {
                    tbody.innerHTML = '<tr><td colspan="10" class="text-center text-muted py-4">لا توجد عقود مطابقة</td></tr>';
                    return;
                }

                tbody.innerHTML = filtered.map(c => {
                    const st = Logic.getContractStatus(c, today);
                    const isLatest = (c.id === c.latest_contract_id);

                    const badge = st === 'مُصفّى' ? '<span class="badge bg-dark">مُصفّى</span>'
                                : st === 'قائم' ? '<span class="badge bg-success">قائم</span>'
                                : '<span class="badge bg-secondary">منتهي</span>';

                    const typeBadge = isLatest
                        ? '<span class="badge bg-primary ms-1">العقد الأخير</span>'
                        : '<span class="badge bg-body-secondary text-body border ms-1">مؤرشف</span>';

                    const canDelete = c.rel_status !== 'مُصفّاة' && isLatest;
                    const actionsHtml = c.rel_status !== 'مُصفّاة'
                        ? `<button class="btn btn-sm btn-outline-secondary me-1" onclick="App.ContractsView.openEditForm(${c.id})" title="تعديل العقد"><i class="bi bi-pencil"></i> تعديل</button>` +
                          (canDelete ? `<button class="btn btn-sm btn-outline-danger" onclick="App.ContractsView.remove(${c.id})" title="حذف العقد"><i class="bi bi-trash"></i></button>` : '')
                        : '<span class="text-muted small">مُصفّى</span>';

                    return `
                        <tr>
                            <td class="fw-bold">${c.prop_desc}</td>
                            <td>${c.first_name} ${c.father_name} ${c.last_name}</td>
                            <td>${Logic.formatDateVisual(c.start_date)}</td>
                            <td>${Logic.formatDateVisual(c.end_date)}</td>
                            <td>${c.months} شهر</td>
                            <td>${Logic.formatSYP(c.monthly_rent)}</td>
                            <td class="fw-bold">${Logic.formatSYP(c.total_rent)}</td>
                            <td>${Logic.formatSYP(c.deposit)}</td>
                            <td>${badge} ${typeBadge}</td>
                            <td class="text-nowrap">${actionsHtml}</td>
                        </tr>
                    `;
                }).join('');
            };

            renderRows();
            document.getElementById('contractSearch').addEventListener('input', renderRows);
            document.getElementById('contractStatusFilter').addEventListener('change', renderRows);
            document.getElementById('btnCopyContractsTable').addEventListener('click', () => UI.copyTable('contractsTable'));
            document.getElementById('btnAddContract').addEventListener('click', () => this.openCreateForm());
        },

        async remove(contractId) {
            const c = DB.Repos.Contracts.getDetailedById(contractId);
            if (!c) return;
            if (c.rel_status === 'مُصفّاة') {
                await UI.showAlert('لا يمكن حذف عقد تابع لعلاقة مُصفّاة.');
                return;
            }
            if (DB.Repos.Contracts.getLatestIdForProperty(c.property_id) !== c.id) {
                await UI.showAlert('لا يمكن حذف عقد قديم يليه عقد أحدث على نفس العقار حتى لا تنكسر سلسلة التواريخ.');
                return;
            }
            if (!(await UI.showConfirm(`هل أنت متأكد من حذف العقد الخاص بالعقار "${c.prop_desc}" والمستأجر "${c.first_name} ${c.last_name}" نهائياً؟`, 'تأكيد حذف عقد'))) return;

            await DB.Repos.Contracts.remove(c);
            App.renderView('contracts');
        },

        bindAutoCalc(prefix, updateEndInitially = true) {
            const recalc = (updateEnd = true) => {
                const s = document.getElementById(`${prefix}Start`).value;
                const m = parseInt(document.getElementById(`${prefix}Months`).value, 10);
                const rent = Logic.parseIntStrict(document.getElementById(`${prefix}Monthly`).value);

                if (updateEnd && s && !isNaN(m) && m >= 1) {
                    document.getElementById(`${prefix}End`).value = Logic.calcContractEndDate(s, m);
                }
                document.getElementById(`${prefix}TotalDisplay`).value = (!isNaN(m) && m >= 1) ? Logic.formatSYP(rent * m) : '';
            };

            recalc(updateEndInitially);
            document.getElementById(`${prefix}Start`).addEventListener('change', () => recalc(true));
            document.getElementById(`${prefix}Months`).addEventListener('input', () => recalc(true));
            document.getElementById(`${prefix}Monthly`).addEventListener('input', () => recalc(false));
        },

        async openCreateForm(preset = null) {
            const props = DB.Repos.Properties.getAvailable();
            const tenants = DB.Repos.Tenants.getActive();
            if (props.length === 0 || tenants.length === 0) {
                await UI.showAlert('يجب توفر عقار واحد (متاح للتأجير) ومستأجر واحد (نشط) على الأقل.');
                return;
            }

            const isRenewal = Boolean(preset);
            const initStart = isRenewal ? preset.start_date : '';
            const initMonths = isRenewal ? preset.months : '';
            const initEnd = isRenewal ? Logic.calcContractEndDate(initStart, initMonths) : '';

            UI.openModal(isRenewal ? 'تجديد عقد إيجار' : 'إضافة عقد إيجار جديد', `
                <form id="contractForm">
                    <div class="row">
                        <div class="col-12 col-md-6 mb-3">
                            <label class="form-label">العقار (المتاح للتأجير) *</label>
                            <select class="form-select" id="cProp" required>
                                <option value="" ${!isRenewal ? 'selected' : ''} disabled>-- اختر العقار --</option>
                                ${props.map(p => `<option value="${p.id}" ${isRenewal && p.id === preset.property_id ? 'selected' : ''}>${p.description}</option>`).join('')}
                            </select>
                        </div>
                        <div class="col-12 col-md-6 mb-3">
                            <label class="form-label">المستأجر (النشط) *</label>
                            <select class="form-select" id="cTenant" required>
                                <option value="" ${!isRenewal ? 'selected' : ''} disabled>-- اختر المستأجر --</option>
                                ${tenants.map(t => `<option value="${t.id}" ${isRenewal && t.id === preset.tenant_id ? 'selected' : ''}>${t.first_name} ${t.father_name} ${t.last_name} (${t.national_id})</option>`).join('')}
                            </select>
                        </div>
                    </div>
                    <div class="row">
                        <div class="col-6 col-md-4 mb-3">
                            <label class="form-label">تاريخ البداية *</label>
                            <input type="date" class="form-control" id="cStart" value="${initStart}" required>
                        </div>
                        <div class="col-6 col-md-4 mb-3">
                            <label class="form-label">عدد الأشهر *</label>
                            <input type="number" class="form-control" id="cMonths" value="${initMonths}" min="1" required>
                        </div>
                        <div class="col-12 col-md-4 mb-3">
                            <label class="form-label">تاريخ النهاية *</label>
                            <input type="date" class="form-control" id="cEnd" value="${initEnd}" required>
                        </div>
                    </div>
                    <div class="row">
                        <div class="col-6 col-md-4 mb-3">
                            <label class="form-label">الإيجار الشهري (ل.س) *</label>
                            <input type="number" class="form-control" id="cMonthly" value="${isRenewal ? preset.monthly_rent : ''}" min="0" step="1" required>
                        </div>
                        <div class="col-6 col-md-4 mb-3">
                            <label class="form-label">إجمالي الإيجار</label>
                            <input type="text" class="form-control fw-bold" id="cTotalDisplay" readonly>
                        </div>
                        <div class="col-12 col-md-4 mb-3">
                            <label class="form-label">مبلغ التأمين (ل.س) *</label>
                            <input type="number" class="form-control" id="cDeposit" value="${isRenewal ? preset.deposit : ''}" min="0" step="1" required>
                        </div>
                    </div>
                    <div class="mb-3">
                        <label class="form-label">ملاحظات</label>
                        <input type="text" class="form-control" id="cNotes">
                    </div>
                    <div class="text-end">
                        <button type="submit" class="btn btn-primary"><i class="bi bi-check-lg me-1"></i> حفظ العقد</button>
                    </div>
                </form>
            `);

            this.bindAutoCalc('c', isRenewal);

            document.getElementById('contractForm').addEventListener('submit', async (e) => {
                e.preventDefault();
                const propId = parseInt(document.getElementById('cProp').value, 10);
                const tenantId = parseInt(document.getElementById('cTenant').value, 10);
                const startDate = document.getElementById('cStart').value;
                const months = parseInt(document.getElementById('cMonths').value, 10);
                const endDate = document.getElementById('cEnd').value;
                const monthlyRent = Logic.parseIntStrict(document.getElementById('cMonthly').value);
                const deposit = Logic.parseIntStrict(document.getElementById('cDeposit').value);

                if (!propId || !tenantId || !startDate || !endDate) {
                    await UI.showAlert('يرجى تعبئة جميع الحقول الإلزامية.');
                    return;
                }
                if (endDate < startDate) {
                    await UI.showAlert('تاريخ النهاية لا يمكن أن يكون قبل تاريخ البداية.');
                    return;
                }

                for (const ex of DB.Repos.Contracts.getPropertyDates(propId)) {
                    if (Logic.datesOverlap(startDate, endDate, ex.start_date, ex.end_date)) {
                        await UI.showAlert(`يوجد تداخل زمني مع عقد آخر على هذا العقار (${Logic.formatDatePlain(ex.start_date)} إلى ${Logic.formatDatePlain(ex.end_date)}).`);
                        return;
                    }
                }

                await DB.Repos.Contracts.create({
                    property_id: propId,
                    tenant_id: tenantId,
                    start_date: startDate,
                    months,
                    end_date: endDate,
                    monthly_rent: monthlyRent,
                    total_rent: monthlyRent * months,
                    deposit,
                    notes: document.getElementById('cNotes').value.trim()
                });

                UI.closeModal();
                App.renderView('contracts');
            });
        },

        openEditForm(contractId) {
            const c = DB.Repos.Contracts.getDetailedById(contractId);
            if (!c) return;

            UI.openModal(`تعديل العقد: ${c.prop_desc} - ${c.first_name} ${c.last_name}`, `
                <form id="editContractForm">
                    <div class="row">
                        <div class="col-6 col-md-4 mb-3">
                            <label class="form-label">تاريخ البداية *</label>
                            <input type="date" class="form-control" id="ecStart" value="${c.start_date}" required>
                        </div>
                        <div class="col-6 col-md-4 mb-3">
                            <label class="form-label">عدد الأشهر *</label>
                            <input type="number" class="form-control" id="ecMonths" value="${c.months}" min="1" required>
                        </div>
                        <div class="col-12 col-md-4 mb-3">
                            <label class="form-label">تاريخ النهاية *</label>
                            <input type="date" class="form-control" id="ecEnd" value="${c.end_date}" required>
                        </div>
                    </div>
                    <div class="row">
                        <div class="col-6 col-md-4 mb-3">
                            <label class="form-label">الإيجار الشهري (ل.س) *</label>
                            <input type="number" class="form-control" id="ecMonthly" value="${c.monthly_rent}" min="0" step="1" required>
                        </div>
                        <div class="col-6 col-md-4 mb-3">
                            <label class="form-label">إجمالي الإيجار</label>
                            <input type="text" class="form-control fw-bold" id="ecTotalDisplay" value="${Logic.formatSYP(c.total_rent)}" readonly>
                        </div>
                        <div class="col-12 col-md-4 mb-3">
                            <label class="form-label">مبلغ التأمين (ل.س) *</label>
                            <input type="number" class="form-control" id="ecDeposit" value="${c.deposit}" min="0" step="1" required>
                        </div>
                    </div>
                    <div class="mb-3">
                        <label class="form-label">ملاحظات</label>
                        <input type="text" class="form-control" id="ecNotes" value="${c.notes || ''}">
                    </div>
                    <div class="text-end">
                        <button type="submit" class="btn btn-primary"><i class="bi bi-check-lg me-1"></i> حفظ التعديلات</button>
                    </div>
                </form>
            `);

            this.bindAutoCalc('ec', false);

            document.getElementById('editContractForm').addEventListener('submit', async (e) => {
                e.preventDefault();
                const startDate = document.getElementById('ecStart').value;
                const months = parseInt(document.getElementById('ecMonths').value, 10);
                const endDate = document.getElementById('ecEnd').value;
                const monthlyRent = Logic.parseIntStrict(document.getElementById('ecMonthly').value);
                const deposit = Logic.parseIntStrict(document.getElementById('ecDeposit').value);

                if (!startDate || !endDate || endDate < startDate) {
                    await UI.showAlert('يرجى التأكد من صحة تاريخ البداية والنهاية.');
                    return;
                }

                for (const ex of DB.Repos.Contracts.getPropertyDates(c.property_id, c.id)) {
                    if (Logic.datesOverlap(startDate, endDate, ex.start_date, ex.end_date)) {
                        await UI.showAlert(`التعديل يسبب تداخلاً زمنياً مع عقد آخر (${Logic.formatDatePlain(ex.start_date)} إلى ${Logic.formatDatePlain(ex.end_date)}).`);
                        return;
                    }
                }

                await DB.Repos.Contracts.update(c.id, {
                    start_date: startDate,
                    months,
                    end_date: endDate,
                    monthly_rent: monthlyRent,
                    total_rent: monthlyRent * months,
                    deposit,
                    notes: document.getElementById('ecNotes').value.trim()
                });

                UI.closeModal();
                App.renderView('contracts');
            });
        }
    },

    // ========================================================================
    // 4. وحدة تجديد العقود
    // ========================================================================
        // ========================================================================
    // 5. وحدة فواتير الخدمات (الماء والكهرباء والاستيراد والتقسيم)
    // ========================================================================
    BillsView: {
        render(container) {
            const bills = DB.Repos.Bills.getAllDetailed();

            container.innerHTML = `
                <div class="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
                    <h4 class="mb-0"><i class="bi bi-receipt me-1"></i> فواتير الخدمات (ماء وكهرباء)</h4>
                    <div class="d-flex flex-wrap gap-2">
                        <button class="btn btn-outline-secondary btn-sm" id="btnCopyBillsTable"><i class="bi bi-clipboard-check me-1"></i> نسخ الجدول</button>
                        <button class="btn btn-outline-primary btn-sm" id="btnImportBillsCSV"><i class="bi bi-file-earmark-arrow-up me-1"></i> استيراد ملف CSV</button>
                        <button class="btn btn-primary btn-sm" id="btnAddManualBill"><i class="bi bi-plus-lg me-1"></i> فاتورة جديدة (يدوي)</button>
                    </div>
                </div>

                <div class="row g-2 mb-3 filter-bar">
                    <div class="col-12 col-md-8">
                        <input type="text" class="form-control" id="billSearch" placeholder="بحث ذكي بالعقار، رقم العداد، الدورة، المبلغ...">
                    </div>
                    <div class="col-12 col-md-4">
                        <select class="form-select" id="billStatusFilter">
                            <option value="all" selected>جميع الفواتير</option>
                            <option value="review_required">بانتظار المراجعة والتدقيق فقط</option>
                            <option value="posted">المرحّلة والمعتمدة فقط</option>
                            <option value="needs_recalc">فواتير تتطلب إعادة احتساب (لتغير العقود)</option>
                        </select>
                    </div>
                </div>

                <div class="table-responsive shadow-sm rounded">
                    <table class="table table-hover align-middle border mb-0" id="billsTable">
                        <thead class="table-light">
                            <tr>
                                <th>العقار</th>
                                <th>نوع الخدمة</th>
                                <th>رقم العداد</th>
                                <th>الدورة</th>
                                <th>فترة الفاتورة</th>
                                <th>المبلغ الإجمالي</th>
                                <th>الحالة</th>
                                <th>المصدر</th>
                                <th>إجراءات</th>
                            </tr>
                        </thead>
                        <tbody id="billTableBody"></tbody>
                    </table>
                </div>
            `;

            const renderRows = () => {
                const search = document.getElementById('billSearch').value;
                const statusFilter = document.getElementById('billStatusFilter').value;
                const tbody = document.getElementById('billTableBody');

                const filtered = bills.filter(b => {
                    if (statusFilter === 'review_required' && b.status !== 'review_required') return false;
                    if (statusFilter === 'posted' && b.status !== 'posted') return false;
                    if (statusFilter === 'needs_recalc' && b.needs_recalc !== 1) return false;
                    return Logic.smartMatch(`${b.prop_desc} ${b.meter_number} ${b.bill_type} ${b.cycle_code} ${b.amount}`, search);
                });

                if (filtered.length === 0) {
                    tbody.innerHTML = '<tr><td colspan="9" class="text-center text-muted py-4">لا توجد فواتير مطابقة</td></tr>';
                    return;
                }

                tbody.innerHTML = filtered.map(b => {
                    let statusBadge = b.status === 'posted'
                        ? '<span class="badge bg-success">مرحّلة</span>'
                        : '<span class="badge bg-warning text-dark">بانتظار المراجعة</span>';

                    if (b.needs_recalc === 1) {
                        statusBadge += ' <span class="badge bg-danger ms-1" title="تغيرت تواريخ عقود هذا العقار بعد إصدار الفاتورة">تتطلب إعادة احتساب</span>';
                    }

                    const sourceBadge = b.source === 'csv'
                        ? '<span class="badge bg-info text-dark">CSV</span>'
                        : '<span class="badge bg-secondary">يدوي</span>';

                    return `
                        <tr>
                            <td class="fw-bold">${b.prop_desc}</td>
                            <td>${b.bill_type}</td>
                            <td class="font-monospace">${b.meter_number}</td>
                            <td class="fw-bold">${b.cycle_code}</td>
                            <td class="small">${Logic.formatDatePlain(b.period_start)} إلى ${Logic.formatDatePlain(b.period_end)}</td>
                            <td class="fw-bold">${Logic.formatSYP(b.amount)}</td>
                            <td>${statusBadge}</td>
                            <td>${sourceBadge}</td>
                            <td class="text-nowrap">
                                <button class="btn btn-sm btn-outline-primary me-1" onclick="App.BillsView.openReviewModal(${b.id})" title="عرض وتدقيق التقسيمات"><i class="bi bi-eye"></i> التدقيق</button>
                                <button class="btn btn-sm btn-outline-danger" onclick="App.BillsView.remove(${b.id})" title="حذف الفاتورة"><i class="bi bi-trash"></i></button>
                            </td>
                        </tr>
                    `;
                }).join('');
            };

            renderRows();
            document.getElementById('billSearch').addEventListener('input', renderRows);
            document.getElementById('billStatusFilter').addEventListener('change', renderRows);
            document.getElementById('btnCopyBillsTable').addEventListener('click', () => UI.copyTable('billsTable'));
            document.getElementById('btnAddManualBill').addEventListener('click', () => this.openManualForm());
            document.getElementById('btnImportBillsCSV').addEventListener('click', () => this.openImportModal());
        },

        openManualForm() {
            const meters = DB.Repos.Meters.getAllWithProperty();
            if (meters.length === 0) {
                UI.showAlert('يجب إضافة عداد ماء أو كهرباء لعقار واحد على الأقل قبل إدخال الفواتير.', 'تنبيه', 'warning');
                return;
            }

            UI.openModal('إدخال فاتورة خدمات يدوياً', `
                <form id="manualBillForm">
                    <div class="row">
                        <div class="col-12 col-md-6 mb-3">
                            <label class="form-label">العداد والعقار المرتبط *</label>
                            <select class="form-select" id="mbMeter" required>
                                <option value="" selected disabled>-- اختر العداد --</option>
                                ${meters.map(m => `<option value="${m.id}" data-prop="${m.property_id}" data-type="${m.meter_type}">${m.meter_type}: ${m.meter_number} (${m.prop_desc})</option>`).join('')}
                            </select>
                        </div>
                        <div class="col-12 col-md-6 mb-3">
                            <label class="form-label">دورة الفاتورة (مثلاً: 2026-1 أو 2026/02) *</label>
                            <input type="text" class="form-control" id="mbCycle" placeholder="سنة-رقم الدورة (1 إلى 6)" required>
                            <div class="form-text">كل دورة تمتد لشهرين (1=كانون الثاني وشباط، 2=آذار ونيسان...).</div>
                        </div>
                    </div>
                    <div class="row">
                        <div class="col-12 col-md-6 mb-3">
                            <label class="form-label">إجمالي مبلغ الفاتورة (ل.س) *</label>
                            <input type="number" class="form-control fw-bold" id="mbAmount" min="0" step="1" required>
                        </div>
                        <div class="col-12 col-md-6 mb-3">
                            <label class="form-label">نوع الفاتورة</label>
                            <input type="text" class="form-control bg-body-secondary text-body" id="mbTypeDisplay" readonly placeholder="يُحدد تلقائياً من العداد">
                        </div>
                    </div>
                    <div class="alert alert-info py-2 small">
                        <i class="bi bi-info-circle me-1"></i> سيقوم النظام تلقائياً بتحديد تواريخ بداية ونهاية الدورة واقتراح تقسيم المبالغ بناءً على عقود المستأجرين خلال تلك الفترة.
                    </div>
                    <div class="text-end">
                        <button type="submit" class="btn btn-primary"><i class="bi bi-check-lg me-1"></i> حفظ ومعاينة التقسيم</button>
                    </div>
                </form>
            `);

            const meterSelect = document.getElementById('mbMeter');
            meterSelect.addEventListener('change', () => {
                const opt = meterSelect.selectedOptions[0];
                if (opt) {
                    document.getElementById('mbTypeDisplay').value = opt.dataset.type;
                }
            });

            document.getElementById('manualBillForm').addEventListener('submit', async (e) => {
                e.preventDefault();
                const meterId = parseInt(meterSelect.value, 10);
                const opt = meterSelect.selectedOptions[0];
                const propertyId = parseInt(opt.dataset.prop, 10);
                const billType = opt.dataset.type;
                const cycleInput = document.getElementById('mbCycle').value;
                const amount = Logic.parseIntStrict(document.getElementById('mbAmount').value);

                const cycleObj = Logic.parseBillingCycle(cycleInput);
                if (!cycleObj) {
                    await UI.showAlert('صيغة الدورة غير صالحة. يرجى إدخال السنة ورقم الدورة بالشكل الصحيح (مثال: 2026-1 أو 2026/2).');
                    return;
                }

                if (DB.Repos.Bills.existsByMeterAndCycle(meterId, cycleObj.code)) {
                    await UI.showAlert('توجد مسبقاً فاتورة مسجلة لهذا العداد في نفس الدورة. لا يمكن تكرار نفس العداد في نفس الدورة.');
                    return;
                }

                const billId = await DB.Repos.Bills.createWithAutoSplit({
                    meter_id: meterId,
                    property_id: propertyId,
                    bill_type: billType,
                    cycle_code: cycleObj.code,
                    period_start: cycleObj.period_start,
                    period_end: cycleObj.period_end,
                    amount,
                    source: 'manual'
                });

                UI.closeModal();
                this.openReviewModal(billId);
                App.renderView('bills');
            });
        },

        openImportModal() {
            UI.openModal('استيراد فواتير الخدمات عبر ملف CSV', `
                <div class="mb-3">
                    <label class="form-label">اختر ملف CSV للفواتير *</label>
                    <input type="file" class="form-control" id="csvFileInput" accept=".csv,.txt">
                    <div class="form-text mt-1">
                        تنسيق الأعمدة المطلوبة في الملف: <strong>نوع الفاتورة (ماء أو كهرباء)، الدورة (مثلاً 2026-1)، رقم العداد، القيمة</strong>.<br>
                        يتم تجاهل سطر الترويسة الأول تلقائياً، وتدعم الفاصلة (<code>,</code>) أو المنقوطة (<code>;</code>).
                    </div>
                </div>
                <div class="text-end">
                    <button type="button" class="btn btn-primary" id="btnPreviewCSV"><i class="bi bi-search me-1"></i> فحص ومعاينة الملف</button>
                </div>
                <div id="csvPreviewArea" class="mt-3"></div>
            `);

            document.getElementById('btnPreviewCSV').addEventListener('click', async () => {
                const fileInput = document.getElementById('csvFileInput');
                if (!fileInput.files[0]) {
                    await UI.showAlert('يرجى اختيار ملف CSV أولاً.');
                    return;
                }
                const text = await fileInput.files[0].text();
                const rows = Logic.parseBillsCSV(text);
                const area = document.getElementById('csvPreviewArea');

                if (rows.length === 0) {
                    area.innerHTML = '<div class="alert alert-warning">الملف فارغ أو لا يحتوي على بيانات صالحة.</div>';
                    return;
                }

                // التحقق من صحة السطور ومطابقة العدادات والتكرارات
                const validRecords = [];
                const errors = [];
                const seenInBatch = new Set();

                rows.forEach(r => {
                    const typeClean = r.raw_type.trim();
                    if (typeClean !== 'ماء' && typeClean !== 'كهرباء') {
                        errors.push(`السطر ${r.line_number}: نوع الفاتورة "${r.raw_type}" غير متاح (يجب أن يكون 'ماء' أو 'كهرباء').`);
                        return;
                    }

                    const cycleObj = Logic.parseBillingCycle(r.raw_cycle);
                    if (!cycleObj) {
                        errors.push(`السطر ${r.line_number}: صيغة الدورة "${r.raw_cycle}" غير صالحة (مثال: 2026-1).`);
                        return;
                    }

                    const meterNum = Logic.normalizeDigits(r.raw_meter).trim();
                    const meter = DB.Repos.Meters.findByTypeAndNumber(typeClean, meterNum);
                    if (!meter) {
                        errors.push(`السطر ${r.line_number}: العداد (${typeClean}: ${meterNum}) غير معرف في النظام.`);
                        return;
                    }

                    const amount = Logic.parseIntStrict(r.raw_amount);
                    if (amount <= 0) {
                        errors.push(`السطر ${r.line_number}: القيمة المالية غير صالحة.`);
                        return;
                    }

                    const batchKey = `${meter.id}_${cycleObj.code}`;
                    if (seenInBatch.has(batchKey)) {
                        errors.push(`السطر ${r.line_number}: تكرار لنفس العداد (${meterNum}) في نفس الدورة (${cycleObj.code}) داخل الملف.`);
                        return;
                    }
                    seenInBatch.add(batchKey);

                    if (DB.Repos.Bills.existsByMeterAndCycle(meter.id, cycleObj.code)) {
                        errors.push(`السطر ${r.line_number}: الفاتورة للعداد (${meterNum}) والدورة (${cycleObj.code}) مسجلة مسبقاً في القاعدة.`);
                        return;
                    }

                    validRecords.push({
                        meter_id: meter.id,
                        property_id: meter.property_id,
                        bill_type: typeClean,
                        cycle_code: cycleObj.code,
                        period_start: cycleObj.period_start,
                        period_end: cycleObj.period_end,
                        amount
                    });
                });

                area.innerHTML = `
                    <div class="card p-3 bg-body-secondary border text-body">
                        <h6 class="fw-bold mb-2"><i class="bi bi-file-earmark-check me-1"></i> تقرير الفحص والمعاينة:</h6>
                        <p class="mb-1">📊 إجمالي السطور المقروءة: <strong>${rows.length}</strong></p>
                        <p class="mb-1 text-success">✅ السطور السليمة الجاهزة للاستيراد: <strong>${validRecords.length}</strong></p>
                        <p class="mb-2 text-danger">❌ السطور المخالفة أو التي تحتوي أخطاء/تكرار: <strong>${errors.length}</strong></p>
                        
                        ${errors.length > 0 ? `
                            <div class="alert alert-danger py-2 small mb-2" style="max-height: 150px; overflow-y: auto;">
                                <ul class="mb-0 ps-3">
                                    ${errors.map(e => `<li>${e}</li>`).join('')}
                                </ul>
                            </div>
                        ` : ''}

                        <div class="text-end mt-2">
                            <button class="btn btn-success" id="btnConfirmImport" ${validRecords.length === 0 ? 'disabled' : ''}>
                                <i class="bi bi-cloud-arrow-up me-1"></i> اعتماد واستيراد (${validRecords.length}) فاتورة سليمة
                            </button>
                        </div>
                    </div>
                `;

                const confirmBtn = document.getElementById('btnConfirmImport');
                if (confirmBtn) {
                    confirmBtn.onclick = async () => {
                        const res = await DB.Repos.Bills.importBatch(validRecords);
                        UI.closeModal();
                        await UI.showAlert(`تم استيراد الفواتير بنجاح!
- تم ترحيل ${res.postedCount} فاتورة لمستأجر واحد تلقائياً.
- تم تحويل ${res.reviewCount} فاتورة تحتاج تدقيق وتقسيم لقائمة المراجعة.`, 'نجاح الاستيراد', 'success');
                        App.renderView('bills');
                    };
                }
            });
        },

        async openReviewModal(billId, forceRecalc = false) {
            let bill = DB.Repos.Bills.getById(billId);
            if (!bill) return;

            // تحديث التقسيمات المقترحة تلقائياً وفق أحدث تواريخ العقود إذا كانت الفاتورة تتطلب إعادة احتساب
            if (bill.needs_recalc === 1 || forceRecalc) {
                await DB.Repos.Bills.refreshSplitsFromCurrentContracts(billId);
                bill = DB.Repos.Bills.getById(billId);
            }
            const splits = DB.Repos.Bills.getSplits(billId);

            const isPosted = bill.status === 'posted';

            UI.openModal(`تدقيق ومعاينة الفاتورة: ${bill.bill_type} - عداد (${bill.meter_number}) - دورة ${bill.cycle_code}`, `
                <div class="mb-3">
                    <div class="row g-2 p-3 bg-body-secondary rounded border mb-3 text-body">
                        <div class="col-6 col-md-3">العقار: <strong class="d-block">${bill.prop_desc}</strong></div>
                        <div class="col-6 col-md-3">إجمالي الفاتورة: <strong class="d-block text-primary">${Logic.formatSYP(bill.amount)}</strong></div>
                        <div class="col-6 col-md-3">فترة الدورة: <strong class="d-block date-rtl">${Logic.formatDatePlain(bill.period_start)} ~ ${Logic.formatDatePlain(bill.period_end)}</strong></div>
                        <div class="col-6 col-md-3">الحالة: <strong class="d-block">${isPosted ? '<span class="text-success">مرحّلة ومعتمدة</span>' : '<span class="text-warning">بانتظار المراجعة</span>'}</strong></div>
                    </div>
                    ${bill.review_reason ? `<div class="alert alert-warning py-2 small mb-3"><i class="bi bi-info-circle me-1"></i> <strong>ملاحظة الخوارزمية:</strong> ${bill.review_reason}</div>` : ''}
                    
                    <div class="d-flex justify-content-between align-items-center mb-2">
                        <h6 class="fw-bold mb-0">توزيع المبالغ على المستأجرين (حسب الأيام):</h6>
                        <button type="button" class="btn btn-sm btn-outline-secondary" onclick="App.BillsView.openReviewModal(${bill.id}, true)">
                            <i class="bi bi-arrow-clockwise me-1"></i> إعادة احتساب وفق العقود الحالية
                        </button>
                    </div>
                    <form id="approveSplitsForm">
                        <div class="table-responsive">
                            <table class="table table-bordered align-middle mb-3" id="splitsTable">
                                <thead class="table-light">
                                    <tr>
                                        <th>المستأجر</th>
                                        <th>فترة التداخل</th>
                                        <th>عدد الأيام</th>
                                        <th>المبلغ المقترح (ل.س)</th>
                                        <th>المبلغ النهائي المعتمد (ل.س)</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${splits.map((s, idx) => `
                                        <tr>
                                            <td class="fw-bold">${s.first_name} ${s.father_name} ${s.last_name} <span class="small text-muted d-block">(${s.national_id})</span></td>
                                            <td class="small date-rtl">${Logic.formatDatePlain(s.overlap_start)} ~ ${Logic.formatDatePlain(s.overlap_end)}</td>
                                            <td class="text-center">${s.days_count} يوم</td>
                                            <td>${Logic.formatSYP(s.suggested_amount)}</td>
                                            <td>
                                                <input type="hidden" name="contract_id" value="${s.contract_id || ''}">
                                                <input type="hidden" name="tenant_id" value="${s.tenant_id}">
                                                <input type="hidden" name="overlap_start" value="${s.overlap_start}">
                                                <input type="hidden" name="overlap_end" value="${s.overlap_end}">
                                                <input type="hidden" name="days_count" value="${s.days_count}">
                                                <input type="hidden" name="suggested_amount" value="${s.suggested_amount}">
                                                <input type="number" class="form-control form-control-sm fw-bold split-amount-input" value="${s.final_amount}" min="0" step="1" required>
                                            </td>
                                        </tr>
                                    `).join('') || '<tr><td colspan="5" class="text-center text-muted">لا توجد حصص مسجلة (العقار شاغر طوال الدورة)</td></tr>'}
                                </tbody>
                            </table>
                        </div>
                        <div class="d-flex justify-content-between align-items-center">
                            <span class="small text-muted">مجموع المبالغ المعتمدة: <strong id="totalAllocatedDisplay">0 ل.س</strong></span>
                            <button type="submit" class="btn btn-success"><i class="bi bi-check-circle-fill me-1"></i> اعتماد وترحيل الفاتورة</button>
                        </div>
                    </form>
                </div>
            `);

            // إضافة إمكانية الإسناد اليدوي للمستأجر عندما تكون الفاتورة ضمن عقار شاغر طوال فترة الدورة
            const isVacantFullCycle = splits.length === 0;
            if (isVacantFullCycle) {
                const allTenants = DB.Repos.Tenants.getAllWithStats();
                const tenantOptions = allTenants.map(t => {
                    const tenantName = `${t.first_name} ${t.father_name} ${t.last_name}`.trim().replace(/\s+/g, ' ');
                    const statusSuffix = t.status === 'نشط' ? '' : ` - ${t.status}`;
                    return `<option value="${t.id}">${tenantName} (${t.national_id})${statusSuffix}</option>`;
                }).join('');
                const assignmentHtml = `
                    <div class="card border-primary mb-3" id="vacantAssignmentSection">
                        <div class="card-body py-2">
                            <div class="small mb-2">
                                <i class="bi bi-person-plus me-1"></i>
                                <strong>إسناد يدوي:</strong> العقار شاغر طوال فترة الدورة ولا يوجد عقد نشط يغطيها. يمكنك اختيار المستأجر المترتب عليه المبلغ وإدخال المبلغ النهائي المعتمد.
                            </div>
                            <div class="row g-2 align-items-end">
                                <div class="col-12 col-md-5">
                                    <label class="form-label fw-bold small mb-1" for="vacantTenantSelect">المستأجر المترتب عليه المبلغ</label>
                                    <select class="form-select" id="vacantTenantSelect">
                                        <option value="">-- اختر المستأجر --</option>
                                        ${tenantOptions}
                                    </select>
                                </div>
                                <div class="col-12 col-md-3">
                                    <label class="form-label fw-bold small mb-1">فترة الدورة</label>
                                    <input type="text" class="form-control" value="${Logic.formatDatePlain(bill.period_start)} ~ ${Logic.formatDatePlain(bill.period_end)}" disabled>
                                </div>
                                <div class="col-12 col-md-4">
                                    <label class="form-label fw-bold small mb-1" for="vacantFinalAmount">المبلغ النهائي المعتمد المترتب على المستأجر (ل.س)</label>
                                    <input type="number" class="form-control fw-bold split-amount-input" id="vacantFinalAmount" min="0" step="1" placeholder="أدخل المبلغ">
                                </div>
                            </div>
                        </div>
                    </div>
                `;
                document.getElementById('splitsTable').closest('.table-responsive').insertAdjacentHTML('afterend', assignmentHtml);
            }

            const inputs = document.querySelectorAll('.split-amount-input');
            const totalDisp = document.getElementById('totalAllocatedDisplay');
            const calcTotal = () => {
                let sum = 0;
                inputs.forEach(inp => sum += Logic.parseIntStrict(inp.value));
                totalDisp.textContent = Logic.formatSYP(sum);
                if (sum !== bill.amount) {
                    totalDisp.classList.add('text-danger');
                    totalDisp.title = 'مجموع الحصص لا يساوي إجمالي الفاتورة!';
                } else {
                    totalDisp.classList.remove('text-danger');
                    totalDisp.title = '';
                }
            };
            calcTotal();
            inputs.forEach(inp => inp.addEventListener('input', calcTotal));

            document.getElementById('approveSplitsForm').addEventListener('submit', async (e) => {
                e.preventDefault();
                const rows = document.querySelectorAll('#splitsTable tbody tr');
                const customSplits = [];
                let sum = 0;

                rows.forEach(tr => {
                    // تخطي صف التنبيه (لا توجد حصص مسجلة) عند غياب الحصص التلقائية
                    const contractInput = tr.querySelector('[name="contract_id"]');
                    if (!contractInput) return;

                    const contractId = contractInput.value;
                    const tenantId = parseInt(tr.querySelector('[name="tenant_id"]').value, 10);
                    const overlapStart = tr.querySelector('[name="overlap_start"]').value;
                    const overlapEnd = tr.querySelector('[name="overlap_end"]').value;
                    const daysCount = parseInt(tr.querySelector('[name="days_count"]').value, 10);
                    const suggestedAmount = parseInt(tr.querySelector('[name="suggested_amount"]').value, 10);
                    const finalAmount = Logic.parseIntStrict(tr.querySelector('.split-amount-input').value);

                    sum += finalAmount;
                    customSplits.push({
                        contract_id: contractId ? parseInt(contractId, 10) : null,
                        tenant_id: tenantId,
                        overlap_start: overlapStart,
                        overlap_end: overlapEnd,
                        days_count: daysCount,
                        suggested_amount: suggestedAmount,
                        final_amount: finalAmount
                    });
                });

                if (isVacantFullCycle) {
                    const vacantTenantSelect = document.getElementById('vacantTenantSelect');
                    const vacantAmountInput = document.getElementById('vacantFinalAmount');
                    const selectedTenantId = vacantTenantSelect ? parseInt(vacantTenantSelect.value, 10) : NaN;
                    const rawAmount = vacantAmountInput ? vacantAmountInput.value.trim() : '';

                    if (!selectedTenantId) {
                        await UI.showAlert('يرجى اختيار المستأجر المترتب عليه المبلغ قبل الاعتماد.');
                        return;
                    }
                    if (rawAmount === '') {
                        await UI.showAlert('يرجى إدخال المبلغ النهائي المعتمد المترتب على المستأجر المختار.');
                        return;
                    }

                    const finalAmount = Logic.parseIntStrict(rawAmount);
                    const daysCount = Logic.daysBetweenInclusive(bill.period_start, bill.period_end);
                    sum += finalAmount;
                    customSplits.push({
                        contract_id: null,
                        tenant_id: selectedTenantId,
                        overlap_start: bill.period_start,
                        overlap_end: bill.period_end,
                        days_count: daysCount,
                        suggested_amount: finalAmount,
                        final_amount: finalAmount
                    });
                }

                if (sum !== bill.amount) {
                    const proceed = await UI.showConfirm(`مجموع الحصص المعتمدة (${Logic.formatSYP(sum)}) لا يطابق إجمالي الفاتورة (${Logic.formatSYP(bill.amount)}). هل تريد المتابعة على هروب هذا الفارق؟`, 'تنبيه مطابق المبالغ', 'نعم، الاعتماد رغم الفارق', 'warning');
                    if (!proceed) return;
                }

                await DB.Repos.Bills.approveSplits(billId, customSplits);
                UI.closeModal();
                await UI.showAlert('تم اعتماد وترحيل الفاتورة بنجاح.', 'تمت العملية', 'success');
                App.renderView('bills');
            });
        },

        async remove(billId) {
            if (!(await UI.showConfirm('هل أنت متأكد من حذف هذه الفاتورة نهائياً؟', 'تأكيد حذف فاتورة'))) return;
            await DB.Repos.Bills.remove(billId);
            App.renderView('bills');
        }
    },

    RenewalsView: {
        render(container) {
            const latestContracts = DB.Repos.Contracts.getOpenLatestForRenewals();

            container.innerHTML = `
                <div class="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
                    <h4 class="mb-0"><i class="bi bi-arrow-repeat me-1"></i> تجديد العقود</h4>
                    <button class="btn btn-outline-secondary btn-sm" id="btnCopyRenewalsTable"><i class="bi bi-clipboard-check me-1"></i> نسخ الجدول</button>
                </div>

                <div class="row g-2 mb-3 filter-bar">
                    <div class="col-12 col-md-7">
                        <input type="text" class="form-control" id="renewalSearch" placeholder="بحث ذكي بالعقار، اسم المستأجر، الرقم الوطني، تاريخ الانتهاء...">
                    </div>
                    <div class="col-12 col-md-5">
                        <select class="form-select" id="renewalDaysFilter">
                            <option value="all">جميع العقود المفتوحة</option>
                            <option value="30">30 يوماً القادمة (أو منتهية)</option>
                            <option value="60">60 يوماً القادمة</option>
                            <option value="90">90 يوماً القادمة</option>
                        </select>
                    </div>
                </div>
                <div class="table-responsive shadow-sm rounded">
                    <table class="table table-hover align-middle border mb-0" id="renewalsTable">
                        <thead class="table-light">
                            <tr>
                                <th>العقار</th>
                                <th>المستأجر</th>
                                <th>تاريخ الانتهاء</th>
                                <th>المتبقي</th>
                                <th>الإيجار الأخير</th>
                                <th>التأمين المقبوض</th>
                                <th>إجراء</th>
                            </tr>
                        </thead>
                        <tbody id="renewalsTableBody"></tbody>
                    </table>
                </div>
            `;

            const renderRows = () => {
                const daysLimit = document.getElementById('renewalDaysFilter').value;
                const searchVal = document.getElementById('renewalSearch').value;
                const tbody = document.getElementById('renewalsTableBody');
                const filtered = latestContracts.filter(c => {
                    if (daysLimit !== 'all' && Logic.daysUntil(c.end_date) > parseInt(daysLimit, 10)) return false;
                    const searchable = `${c.prop_desc} ${c.first_name} ${c.father_name} ${c.last_name} ${c.national_id || ''} ${Logic.formatDatePlain(c.end_date)} ${c.end_date} ${c.monthly_rent}`;
                    return Logic.smartMatch(searchable, searchVal);
                });

                if (filtered.length === 0) {
                    tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted py-4">لا توجد عقود مطابقة للتصفية</td></tr>';
                    return;
                }

                tbody.innerHTML = filtered.map(c => {
                    const diff = Logic.daysUntil(c.end_date);
                    const diffBadge = diff < 0
                        ? `<span class="badge bg-danger">منتهي منذ ${Math.abs(diff)} يوم</span>`
                        : `<span class="badge bg-warning text-dark">باقي ${diff} يوم</span>`;

                    const tenantObj = DB.Repos.Tenants.getById(c.tenant_id);
                    const fullName = `${c.first_name} ${c.father_name} ${c.last_name}`.trim().replace(/\s+/g, ' ');
                    const openRels = DB.Repos.Statements.getOpenRelationsForTenant(c.tenant_id);
                    const matchingRel = openRels.find(r => r.property_id === c.property_id);
                    const totalReceivedDeposit = matchingRel ? matchingRel.total_deposit : c.deposit;
                    const defaultDeposit = Math.max(0, c.monthly_rent - totalReceivedDeposit);

                    const presetJson = JSON.stringify({
                        property_id: c.property_id,
                        tenant_id: c.tenant_id,
                        start_date: Logic.addDaysISO(c.end_date, 1),
                        months: c.months,
                        monthly_rent: c.monthly_rent,
                        deposit: defaultDeposit
                    });

                    const msgDataJson = JSON.stringify({
                        prop_desc: c.prop_desc,
                        tenant_name: fullName,
                        gender: tenantObj?.gender || 'ذكر',
                        end_date: c.end_date,
                        monthly_rent: c.monthly_rent,
                        months: c.months,
                        received_deposit: totalReceivedDeposit,
                        default_deposit: defaultDeposit
                    });

                    return `
                        <tr>
                            <td class="fw-bold">${c.prop_desc}</td>
                            <td>${fullName}</td>
                            <td>${Logic.formatDateVisual(c.end_date)}</td>
                            <td>${diffBadge}</td>
                            <td>${Logic.formatSYP(c.monthly_rent)}</td>
                            <td>${Logic.formatSYP(totalReceivedDeposit)}</td>
                            <td class="text-nowrap">
                                <button class="btn btn-sm btn-success me-1" onclick='App.RenewalsView.openRenewalMessageModal(${msgDataJson})' title="توليد ونسخ رسالة تذكير بالتجديد"><i class="bi bi-whatsapp me-1"></i> رسالة التجديد</button>
                                <button class="btn btn-sm btn-primary" onclick='App.ContractsView.openCreateForm(${presetJson})'><i class="bi bi-arrow-repeat me-1"></i> تجديد بعقد جديد</button>
                            </td>
                        </tr>
                    `;
                }).join('');
            };

            renderRows();
            document.getElementById('renewalSearch').addEventListener('input', renderRows);
            document.getElementById('renewalDaysFilter').addEventListener('change', renderRows);
            document.getElementById('btnCopyRenewalsTable').addEventListener('click', () => UI.copyTable('renewalsTable'));
        },

        openRenewalMessageModal(data) {
            UI.openModal(`رسالة تجديد العقد: ${data.prop_desc} - ${data.tenant_name}`, `
                <div class="row g-2 mb-3">
                    <div class="col-12 col-md-4">
                        <label class="form-label fw-bold small mb-1">الأجرة الشهرية (ل.س) *</label>
                        <input type="number" class="form-control fw-bold" id="renMsgMonthly" value="${data.monthly_rent}" min="0" step="1">
                    </div>
                    <div class="col-6 col-md-4">
                        <label class="form-label fw-bold small mb-1">عدد الأشهر *</label>
                        <input type="number" class="form-control fw-bold" id="renMsgMonths" value="${data.months}" min="1" step="1">
                    </div>
                    <div class="col-6 col-md-4">
                        <label class="form-label fw-bold small mb-1">مبلغ التأمين المطلوب (ل.س) *</label>
                        <input type="number" class="form-control fw-bold" id="renMsgDeposit" value="${data.default_deposit}" min="0" step="1">
                        <div class="form-text small">مجموع التأمين المستلم: ${Logic.formatSYP(data.received_deposit)}</div>
                    </div>
                </div>

                <div class="card bg-body-secondary border mb-3">
                    <div class="card-body py-2">
                        <div class="d-flex justify-content-between align-items-center mb-1">
                            <label class="form-label small fw-bold mb-0"><i class="bi bi-chat-text me-1"></i> معاينة رسالة التجديد المنسقة بالأعمدة:</label>
                            <span class="badge bg-secondary">خط أحادي المسافة لواتساب</span>
                        </div>
                        <textarea class="form-control form-control-sm font-monospace" dir="rtl" rows="13" readonly id="renMsgPreviewBox"></textarea>
                    </div>
                </div>

                <div class="d-flex flex-wrap justify-content-end gap-2">
                    <button type="button" class="btn btn-outline-primary btn-sm" id="btnCopyRenMsgNormal">
                        <i class="bi bi-clipboard me-1"></i> نسخ نص الرسالة
                    </button>
                    <button type="button" class="btn btn-success btn-sm" id="btnCopyRenMsgWhatsApp" title="ينسخ الرسالة محاطة بـ \`\`\` لتظهر في واتساب بخط أحادي المسافة وأعمدة متراصة">
                        <i class="bi bi-whatsapp me-1"></i> نسخ نص الرسالة لواتساب
                    </button>
                </div>
            `);

            const monthlyInp = document.getElementById('renMsgMonthly');
            const monthsInp = document.getElementById('renMsgMonths');
            const depositInp = document.getElementById('renMsgDeposit');
            const previewBox = document.getElementById('renMsgPreviewBox');

            const getTexts = () => {
                const payload = {
                    tenantName: data.tenant_name,
                    gender: data.gender,
                    endDateIso: data.end_date,
                    monthlyRent: Logic.parseIntStrict(monthlyInp.value),
                    months: Math.max(1, parseInt(monthsInp.value, 10) || 1),
                    deposit: Logic.parseIntStrict(depositInp.value)
                };
                return {
                    plain: Logic.buildRenewalClaimText(payload, false),
                    wa: Logic.buildRenewalClaimText(payload, true)
                };
            };

            const updatePreview = () => {
                previewBox.value = getTexts().plain;
            };

            updatePreview();
            monthlyInp.addEventListener('input', updatePreview);
            monthsInp.addEventListener('input', updatePreview);
            depositInp.addEventListener('input', updatePreview);

            document.getElementById('btnCopyRenMsgNormal').addEventListener('click', async () => {
                const ok = await Logic.copyPlainTextToClipboard(getTexts().plain);
                if (ok) {
                    await UI.showAlert('تم نسخ نص رسالة التجديد بنجاح.', 'تم النسخ', 'success');
                } else {
                    await UI.showAlert('تعذر النسخ التلقائي، يرجى تحديد النص من مربع المعاينة ونسخه يدوياً.', 'تنبيه', 'warning');
                }
            });

            document.getElementById('btnCopyRenMsgWhatsApp').addEventListener('click', async () => {
                const ok = await Logic.copyPlainTextToClipboard(getTexts().wa);
                if (ok) {
                    await UI.showAlert('تم نسخ رسالة التجديد المهيأة لواتساب (بخط أحادي المسافة ```) بنجاح! الصقها مباشرة في محادثة واتساب لتظهر بتنسيق الأعمدة.', 'تم النسخ لواتساب', 'success');
                } else {
                    await UI.showAlert('تعذر النسخ التلقائي، يرجى نسخ النص يدوياً.', 'تنبيه', 'warning');
                }
            });
        }
    },


    // ========================================================================
    // 6. وحدة كشوف الحساب والصيانة المترتبة على المستأجرين وتصفية العقود
    // ========================================================================
    StatementsView: {
        state: {
            tenantId: '',
            propertyId: 'all',
            statementType: 'comprehensive', // 'comprehensive' | 'unpaid_utilities'
            includeArchived: false
        },

        render(container) {
            const allTenants = DB.Repos.Tenants.getAllWithStats();
            const visibleTenants = allTenants.filter(t => {
                const hasOpen = DB.Repos.Statements.getOpenRelationsForTenant(t.id).length > 0;
                if (hasOpen) return true;
                if (this.state.includeArchived) {
                    return DB.Repos.Statements.getPropertiesForTenant(t.id, true).length > 0;
                }
                return false;
            });

            if (this.state.tenantId && !visibleTenants.some(t => String(t.id) === String(this.state.tenantId))) {
                this.state.tenantId = '';
                this.state.propertyId = 'all';
            }

            const selectedTenant = this.state.tenantId ? DB.Repos.Tenants.getById(parseInt(this.state.tenantId, 10)) : null;
            const tenantProps = selectedTenant ? DB.Repos.Statements.getPropertiesForTenant(selectedTenant.id, this.state.includeArchived) : [];
            const openRelations = selectedTenant ? DB.Repos.Statements.getOpenRelationsForTenant(selectedTenant.id) : [];

            if (this.state.propertyId !== 'all' && !tenantProps.some(p => String(p.id) === String(this.state.propertyId))) {
                this.state.propertyId = 'all';
            }

            container.innerHTML = `
                <!-- رأس الصفحة: عنوان + إجراءات الصيانة الأساسية فقط -->
                <div class="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2 no-print">
                    <h4 class="mb-0"><i class="bi bi-journal-text me-1"></i> كشوف حساب المستأجرين والصيانة</h4>
                    <div class="d-flex gap-2">
                        <button class="btn btn-outline-secondary btn-sm" id="btnManageMaintenance">
                            <i class="bi bi-tools me-1"></i> سجل الصيانة
                        </button>
                        <button class="btn btn-primary btn-sm" id="btnAddMaintenance">
                            <i class="bi bi-plus-lg me-1"></i> إضافة صيانة
                        </button>
                    </div>
                </div>

                <!-- لوحة الفلترة واختيار المستأجر والعقار ونوع الكشف -->
                <div class="card shadow-sm mb-3 no-print">
                    <div class="card-body py-3">
                        <div class="row g-3 align-items-end">
                            <div class="col-12 col-md-4">
                                <label class="form-label fw-bold small text-muted mb-1">المستأجر</label>
                                <select class="form-select" id="stmtTenantSelect">
                                    <option value="">-- اختر المستأجر لعرض الكشف --</option>
                                    ${visibleTenants.map(t => {
                                        const hasOpen = DB.Repos.Statements.getOpenRelationsForTenant(t.id).length > 0;
                                        const baseLabel = App.TenantsView.formatDisplay(t, allTenants);
                                        const label = hasOpen ? baseLabel : `${baseLabel} (أرشيف مُصفّى)`;
                                        return `<option value="${t.id}" ${String(t.id) === String(this.state.tenantId) ? 'selected' : ''}>${label}</option>`;
                                    }).join('')}
                                </select>
                            </div>
                            <div class="col-12 col-md-4">
                                <label class="form-label fw-bold small text-muted mb-1">العقار</label>
                                <select class="form-select" id="stmtPropertySelect" ${!selectedTenant ? 'disabled' : ''}>
                                    <option value="all" ${this.state.propertyId === 'all' ? 'selected' : ''}>جميع عقارات المستأجر</option>
                                    ${tenantProps.map(p => `<option value="${p.id}" ${String(p.id) === String(this.state.propertyId) ? 'selected' : ''}>${p.description}</option>`).join('')}
                                </select>
                            </div>
                            <div class="col-12 col-md-4">
                                <label class="form-label fw-bold small text-muted mb-1">نوع العرض</label>
                                <div class="btn-group w-100" role="group" aria-label="نوع كشف الحساب">
                                    <input type="radio" class="btn-check" name="stmtTypeRadio" id="radioStmtComp" value="comprehensive" ${this.state.statementType === 'comprehensive' ? 'checked' : ''} ${!selectedTenant ? 'disabled' : ''}>
                                    <label class="btn btn-outline-primary" for="radioStmtComp"><i class="bi bi-list-ul me-1"></i> الكشف الشامل</label>

                                    <input type="radio" class="btn-check" name="stmtTypeRadio" id="radioStmtUnpaid" value="unpaid_utilities" ${this.state.statementType === 'unpaid_utilities' ? 'checked' : ''} ${!selectedTenant ? 'disabled' : ''}>
                                    <label class="btn btn-outline-danger" for="radioStmtUnpaid"><i class="bi bi-exclamation-circle me-1"></i> غير المسددة فقط</label>
                                </div>
                            </div>
                        </div>

                        <div class="d-flex flex-wrap justify-content-between align-items-center mt-3 pt-2 border-top gap-2">
                            <div class="form-check form-switch mb-0">
                                <input class="form-check-input" type="checkbox" id="chkIncludeArchived" ${this.state.includeArchived ? 'checked' : ''}>
                                <label class="form-check-label small text-muted" for="chkIncludeArchived">
                                    تضمين الأرشيف والحسابات المُصفّاة
                                </label>
                            </div>

                            ${selectedTenant ? `
                                <div class="d-flex flex-wrap gap-2">
                                    <button class="btn btn-outline-secondary btn-sm" id="btnCopyStatementTable">
                                        <i class="bi bi-clipboard-check me-1"></i> نسخ الجدول
                                    </button>
                                    <button class="btn btn-outline-secondary btn-sm" id="btnPrintStatement">
                                        <i class="bi bi-printer me-1"></i> طباعة
                                    </button>
                                    ${openRelations.length > 0 ? `
                                        <button class="btn btn-outline-danger btn-sm" id="btnSettleAccount" title="إنهاء العلاقة الإيجارية وإعادة التأمين وتصفية الحساب">
                                            <i class="bi bi-door-open me-1"></i> تصفية الحساب وإعادة التأمين
                                        </button>
                                    ` : ''}
                                </div>
                            ` : ''}
                        </div>
                    </div>
                </div>

                <div id="statementDisplayArea"></div>
            `;

            document.getElementById('stmtTenantSelect').addEventListener('change', (e) => {
                this.state.tenantId = e.target.value;
                this.state.propertyId = 'all';
                this.render(container);
            });

            document.getElementById('stmtPropertySelect').addEventListener('change', (e) => {
                this.state.propertyId = e.target.value;
                this.render(container);
            });

            document.querySelectorAll('input[name="stmtTypeRadio"]').forEach(radio => {
                radio.addEventListener('change', (e) => {
                    if (e.target.checked) {
                        this.state.statementType = e.target.value;
                        this.render(container);
                    }
                });
            });

            document.getElementById('chkIncludeArchived').addEventListener('change', (e) => {
                this.state.includeArchived = e.target.checked;
                this.render(container);
            });

            const settleBtn = document.getElementById('btnSettleAccount');
            if (settleBtn && selectedTenant) {
                settleBtn.addEventListener('click', () => this.openSettleAccountModal(selectedTenant));
            }
            const printBtn = document.getElementById('btnPrintStatement');
            if (printBtn) {
                printBtn.addEventListener('click', () => window.print());
            }
            const copyBtn = document.getElementById('btnCopyStatementTable');
            if (copyBtn) {
                copyBtn.addEventListener('click', () => UI.copyTable('statementTable'));
            }
            document.getElementById('btnAddMaintenance').addEventListener('click', () => this.openAddMaintenanceModal(this.state.tenantId));
            document.getElementById('btnManageMaintenance').addEventListener('click', () => this.openMaintenanceListModal(this.state.tenantId));

            const area = document.getElementById('statementDisplayArea');
            if (!selectedTenant) {
                area.innerHTML = `
                    <div class="card border-0 bg-body-tertiary text-center py-5">
                        <div class="card-body text-muted">
                            <i class="bi bi-person-lines-fill fs-1 d-block mb-2 opacity-50"></i>
                            <h6 class="fw-bold mb-1">لم يتم اختيار مستأجر بعد</h6>
                            <p class="small mb-0">اختر المستأجر من القائمة أعلاه لعرض كشف الحساب الشامل أو المستحقات غير المسددة.</p>
                        </div>
                    </div>
                `;
                return;
            }

            const propIdFilter = this.state.propertyId === 'all' ? null : parseInt(this.state.propertyId, 10);
            const propLabel = propIdFilter ? (tenantProps.find(p => p.id === propIdFilter)?.description || '') : '';
            const tenantFullName = `${selectedTenant.first_name} ${selectedTenant.father_name} ${selectedTenant.last_name}`;

            if (this.state.statementType === 'unpaid_utilities') {
                this.renderUnpaidStatement(area, selectedTenant, tenantFullName, propIdFilter, propLabel);
            } else {
                this.renderComprehensiveStatement(area, selectedTenant, tenantFullName, propIdFilter, propLabel);
            }
        },

        renderComprehensiveStatement(area, tenant, tenantFullName, propIdFilter, propLabel) {
            const { entries, summary } = DB.Repos.Statements.buildComprehensiveStatement(tenant.id, propIdFilter, this.state.includeArchived);
            const titlePrefix = tenant.gender === 'أنثى' ? 'السيدة' : 'السيد';

            area.innerHTML = `
                <!-- ترويسة الكشف وملخص الأرقام في بطاقة موحدة أنيقة -->
                <div class="card shadow-sm mb-3">
                    <div class="card-header bg-transparent py-2 px-3 d-flex flex-wrap justify-content-between align-items-center gap-2">
                        <div>
                            <span class="fw-bold text-primary fs-6">${titlePrefix}: ${tenantFullName}</span>
                            <span class="text-muted small ms-2">(${tenant.national_id})</span>
                            ${tenant.phone ? `<span class="text-muted small ms-2">| <i class="bi bi-telephone"></i> ${tenant.phone}</span>` : ''}
                        </div>
                        <div class="small text-muted">
                            النطاق: <strong>${propLabel || 'جميع العقارات'}</strong> • تاريخ الإصدار: ${Logic.formatDateVisual(Logic.todayISO())}
                        </div>
                    </div>
                    <div class="card-body py-2 px-3">
                        <div class="row g-3 text-center">
                            <div class="col-6 col-md-3 border-end-md">
                                <div class="small text-muted">التأمينات المستلمة</div>
                                <div class="fw-bold fs-6 text-info">${Logic.formatSYP(summary.totalDeposits)}</div>
                            </div>
                            <div class="col-6 col-md-3 border-end-md">
                                <div class="small text-muted">فواتير الخدمات (المسدد / الكلي)</div>
                                <div class="fw-bold small">${Logic.formatSYP(summary.paidUtilities)} / ${Logic.formatSYP(summary.totalUtilities)}</div>
                                ${summary.unpaidUtilities > 0 ? `<div class="small text-danger fw-semibold">متبقي: ${Logic.formatSYP(summary.unpaidUtilities)}</div>` : '<div class="small text-success">مسددة بالكامل</div>'}
                            </div>
                            <div class="col-6 col-md-3 border-end-md">
                                <div class="small text-muted">أعمال الصيانة (المسدد / الكلي)</div>
                                <div class="fw-bold small">${Logic.formatSYP(summary.paidMaint)} / ${Logic.formatSYP(summary.totalMaint)}</div>
                                ${summary.unpaidMaint > 0 ? `<div class="small text-danger fw-semibold">متبقي: ${Logic.formatSYP(summary.unpaidMaint)}</div>` : '<div class="small text-success">مسددة بالكامل</div>'}
                            </div>
                            <div class="col-6 col-md-3">
                                <div class="small text-muted">إجمالي الذمة غير المسددة</div>
                                <div class="fw-bold fs-5 ${summary.totalUnpaidDue > 0 ? 'text-danger' : 'text-success'}">${Logic.formatSYP(summary.totalUnpaidDue)}</div>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- شريط البحث في الحركات -->
                <div class="mb-2 no-print">
                    <input type="text" class="form-control" id="stmtEntriesSearch" placeholder="بحث ذكي في الحركات (التاريخ، نوع الحركة، البيان، المبلغ، الحالة)...">
                </div>

                <!-- جدول القيود المرتب زمنياً -->
                <div class="table-responsive shadow-sm rounded">
                    <table class="table table-hover align-middle border mb-0" id="statementTable">
                        <thead class="table-light">
                            <tr>
                                <th>التاريخ</th>
                                <th>نوع الحركة</th>
                                <th>البيان والتفاصيل</th>
                                <th>مدين (مترتب)</th>
                                <th>دائن (مدفوع/مقبوض)</th>
                                <th>الحالة</th>
                                <th class="no-print">إجراء</th>
                            </tr>
                        </thead>
                        <tbody id="stmtEntriesTbody"></tbody>
                    </table>
                </div>
            `;

            const renderEntries = () => {
                const searchVal = document.getElementById('stmtEntriesSearch').value;
                const tbody = document.getElementById('stmtEntriesTbody');
                const filtered = entries.filter(item => {
                    const searchable = `${Logic.formatDatePlain(item.date)} ${item.date} ${item.category_label} ${item.description} ${item.debit || ''} ${item.credit || ''} ${item.status_badge}`;
                    return Logic.smartMatch(searchable, searchVal);
                });

                if (filtered.length === 0) {
                    tbody.innerHTML = `<tr><td colspan="7" class="text-center text-muted py-4">${entries.length === 0 ? 'لا توجد حركات مالية مسجلة لهذا المستأجر ضمن النطاق الحالي' : 'لا توجد حركات مطابقة لعبارة البحث'}</td></tr>`;
                    return;
                }

                tbody.innerHTML = filtered.map(item => {
                    let badgeClass = 'bg-secondary';
                    if (item.category === 'deposit') badgeClass = 'bg-info text-dark';
                    else if (item.category === 'deposit_refund') badgeClass = 'bg-dark';
                    else if (item.category === 'utility_payment' || item.category === 'maint_payment') badgeClass = 'bg-success';
                    else if (item.is_paid) badgeClass = 'bg-success-subtle text-success border border-success';
                    else badgeClass = 'bg-danger';

                    let actionBtn = '<span class="text-muted small">-</span>';
                    if (item.action_type === 'utility') {
                        actionBtn = item.is_paid
                            ? `<button class="btn btn-sm btn-outline-warning" onclick="App.StatementsView.toggleUtilitySplitPaid(${item.ref_id}, false)" title="إلغاء وسم التسديد"><i class="bi bi-arrow-counterclockwise"></i> إلغاء التسديد</button>`
                            : `<button class="btn btn-sm btn-success" onclick="App.StatementsView.toggleUtilitySplitPaid(${item.ref_id}, true)" title="وسم الفاتورة كمسددة"><i class="bi bi-check2-circle me-1"></i> تسديد</button>`;
                    } else if (item.action_type === 'maint') {
                        actionBtn = item.is_paid
                            ? `<button class="btn btn-sm btn-outline-warning" onclick="App.StatementsView.toggleMaintPaid(${item.ref_id}, false)" title="إلغاء وسم التسديد"><i class="bi bi-arrow-counterclockwise"></i> إلغاء التسديد</button>`
                            : `<button class="btn btn-sm btn-success" onclick="App.StatementsView.toggleMaintPaid(${item.ref_id}, true)" title="وسم الصيانة كمسددة"><i class="bi bi-check2-circle me-1"></i> تسديد</button>`;
                    }

                    return `
                        <tr>
                            <td>${Logic.formatDateVisual(item.date)}</td>
                            <td class="fw-bold">${item.category_label}</td>
                            <td>${item.description}</td>
                            <td class="${item.debit > 0 ? 'fw-bold text-danger' : 'text-muted'}">${item.debit > 0 ? Logic.formatSYP(item.debit) : '-'}</td>
                            <td class="${item.credit > 0 ? 'fw-bold text-success' : 'text-muted'}">${item.credit > 0 ? Logic.formatSYP(item.credit) : '-'}</td>
                            <td><span class="badge ${badgeClass}">${item.status_badge}</span></td>
                            <td class="text-nowrap no-print">${actionBtn}</td>
                        </tr>
                    `;
                }).join('');
            };

            renderEntries();
            document.getElementById('stmtEntriesSearch').addEventListener('input', renderEntries);
        },

        renderUnpaidStatement(area, tenant, tenantFullName, propIdFilter, propLabel) {
            const unpaidSplits = DB.Repos.Statements.getTenantUtilitySplits(tenant.id, propIdFilter, true, false);
            const unpaidMaint = DB.Repos.Maintenance.getUnpaidByTenant(tenant.id);

            const totalBills = unpaidSplits.reduce((sum, s) => sum + s.final_amount, 0);
            const totalMaint = unpaidMaint.reduce((sum, m) => sum + m.amount, 0);
            const grandTotal = totalBills + totalMaint;
            const totalItemsCount = unpaidSplits.length + unpaidMaint.length;

            const plainClaimText = Logic.buildUnpaidClaimText(tenant, unpaidSplits, unpaidMaint, false);
            const waMonoClaimText = Logic.buildUnpaidClaimText(tenant, unpaidSplits, unpaidMaint, true);
            const titlePrefix = tenant.gender === 'أنثى' ? 'السيدة' : 'السيد';

            area.innerHTML = `
                <div class="card shadow-sm mb-3">
                    <div class="card-header bg-transparent py-2 px-3 d-flex flex-wrap justify-content-between align-items-center gap-2">
                        <div>
                            <span class="fw-bold text-danger fs-6">المستحقات غير المسددة — ${titlePrefix}: ${tenantFullName}</span>
                            <span class="text-muted small ms-2">(${propLabel || 'جميع العقارات'})</span>
                        </div>
                        <div class="d-flex flex-wrap gap-2 no-print">
                            ${totalItemsCount > 0 ? `
                                <button class="btn btn-outline-secondary btn-sm" type="button" data-bs-toggle="collapse" data-bs-target="#claimPreviewCollapse" aria-expanded="false">
                                    <i class="bi bi-eye me-1"></i> معاينة الرسالة
                                </button>
                                <button class="btn btn-outline-primary btn-sm" id="btnCopyClaimNormal">
                                    <i class="bi bi-clipboard me-1"></i> نسخ المطالبة
                                </button>
                                <button class="btn btn-success btn-sm" id="btnCopyClaimWhatsApp" title="ينسخ الرسالة محاطة بـ \`\`\` لتظهر في واتساب بخط أحادي المسافة وأعمدة متراصة">
                                    <i class="bi bi-whatsapp me-1"></i> نسخ لواتساب
                                </button>
                            ` : ''}
                        </div>
                    </div>

                    ${totalItemsCount > 0 ? `
                        <div class="collapse border-bottom bg-body-tertiary no-print" id="claimPreviewCollapse">
                            <div class="p-3">
                                <div class="d-flex justify-content-between align-items-center mb-1">
                                    <span class="small fw-bold text-muted">نص رسالة المطالبة (منسق بالأعمدة):</span>
                                    <span class="badge bg-secondary">خط أحادي المسافة</span>
                                </div>
                                <textarea class="form-control form-control-sm font-monospace" dir="rtl" rows="8" readonly id="claimPreviewBox">${plainClaimText}</textarea>
                            </div>
                        </div>
                    ` : ''}

                    <div class="table-responsive">
                        <table class="table table-hover align-middle mb-0" id="statementTable">
                            <thead class="table-light">
                                <tr>
                                    <th>النوع</th>
                                    <th>البيان والتفاصيل</th>
                                    <th>العقار / العداد</th>
                                    <th>التاريخ / الدورة</th>
                                    <th>المبلغ المستحق</th>
                                    <th class="no-print">إجراء</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${unpaidSplits.map(s => {
                                    const isPartial = (s.bill_splits_count > 1) || (s.final_amount < s.bill_total_amount);
                                    const cycleDisp = Logic.formatCycleDisplay(s.cycle_code);
                                    const label = isPartial
                                        ? `حصة فاتورة ${s.bill_type} (${s.days_count} يوم)`
                                        : `فاتورة ${s.bill_type}`;
                                    return `
                                        <tr>
                                            <td class="fw-bold text-primary">فاتورة ${s.bill_type}</td>
                                            <td>${label}</td>
                                            <td class="small">${s.prop_desc} <span class="text-muted font-monospace">(${s.meter_number})</span></td>
                                            <td class="fw-bold">دورة ${cycleDisp}</td>
                                            <td class="fw-bold text-danger">${Logic.formatSYP(s.final_amount)}</td>
                                            <td class="text-nowrap no-print">
                                                <button class="btn btn-sm btn-success" onclick="App.StatementsView.toggleUtilitySplitPaid(${s.id}, true)">
                                                    <i class="bi bi-check2-circle me-1"></i> تسديد
                                                </button>
                                            </td>
                                        </tr>
                                    `;
                                }).join('')}
                                ${unpaidMaint.map(m => `
                                    <tr>
                                        <td class="fw-bold text-warning-emphasis">أعمال صيانة</td>
                                        <td>${m.description}</td>
                                        <td class="small text-muted">ذمة شخصية على المستأجر</td>
                                        <td>${Logic.formatDateVisual(m.maint_date)}</td>
                                        <td class="fw-bold text-danger">${Logic.formatSYP(m.amount)}</td>
                                        <td class="text-nowrap no-print">
                                            <button class="btn btn-sm btn-success" onclick="App.StatementsView.toggleMaintPaid(${m.id}, true)">
                                                <i class="bi bi-check2-circle me-1"></i> تسديد
                                            </button>
                                        </td>
                                    </tr>
                                `).join('')}
                                ${totalItemsCount === 0 ? '<tr><td colspan="6" class="text-center text-success py-4 fw-bold"><i class="bi bi-check-circle-fill me-1"></i> لا توجد أي فواتير خدمات أو أعمال صيانة غير مسددة على هذا المستأجر!</td></tr>' : ''}
                            </tbody>
                            ${totalItemsCount > 0 ? `
                                <tfoot class="table-light">
                                    <tr>
                                        <td colspan="4" class="fw-bold text-end">المجموع الإجمالي للمستحقات غير المسددة:</td>
                                        <td class="fw-bold text-danger fs-6">${Logic.formatSYP(grandTotal)}</td>
                                        <td class="no-print"></td>
                                    </tr>
                                </tfoot>
                            ` : ''}
                        </table>
                    </div>
                </div>
            `;

            const copyNormalBtn = document.getElementById('btnCopyClaimNormal');
            if (copyNormalBtn) {
                copyNormalBtn.addEventListener('click', async () => {
                    const ok = await Logic.copyPlainTextToClipboard(plainClaimText);
                    if (ok) {
                        await UI.showAlert('تم نسخ نص المطالبة بنجاح.', 'تم النسخ', 'success');
                    } else {
                        await UI.showAlert('تعذر النسخ التلقائي، يرجى فتح المعاينة ونسخ النص يدوياً.', 'تنبيه', 'warning');
                    }
                });
            }

            const copyWaBtn = document.getElementById('btnCopyClaimWhatsApp');
            if (copyWaBtn) {
                copyWaBtn.addEventListener('click', async () => {
                    const ok = await Logic.copyPlainTextToClipboard(waMonoClaimText);
                    if (ok) {
                        await UI.showAlert('تم نسخ نص المطالبة المهيأ لواتساب (بخط أحادي المسافة ```) بنجاح! الصقه مباشرة في محادثة واتساب ليظهر بتنسيق الأعمدة.', 'تم النسخ لواتساب', 'success');
                    } else {
                        await UI.showAlert('تعذر النسخ التلقائي، يرجى نسخ النص يدوياً.', 'تنبيه', 'warning');
                    }
                });
            }
        },

        openSettleAccountModal(tenant) {
            const openRels = DB.Repos.Statements.getOpenRelationsForTenant(tenant.id);
            if (openRels.length === 0) {
                UI.showAlert('لا توجد علاقات إيجارية مفتوحة لهذا المستأجر حالياً.', 'تنبيه', 'info');
                return;
            }

            UI.openModal(`تصفية حساب وإعادة التأمين: ${tenant.first_name} ${tenant.father_name} ${tenant.last_name}`, `
                <form id="settleAccountForm">
                    <div class="alert alert-info small py-2 mb-3">
                        <i class="bi bi-info-circle me-1"></i>
                        تؤدي تصفية الحساب إلى إنهاء العلاقة الإيجارية الحالية وتوثيق إعادة مبلغ التأمين، بحيث إذا عاد المستأجر مستقبلاً واستأجر نفس العقار يُفتح له كشف جديد نظيف دون تداخل مع حساباته القديمة.
                    </div>
                    <div class="mb-3">
                        <label class="form-label fw-bold">اختر العقار / العلاقة المراد تصفيتها *</label>
                        <select class="form-select" id="settleRelId" required>
                            ${openRels.map(r => `<option value="${r.id}" data-deposit="${r.total_deposit}">${r.prop_desc} (التأمين المسجل: ${Logic.formatSYP(r.total_deposit)})</option>`).join('')}
                        </select>
                    </div>
                    <div class="row">
                        <div class="col-12 col-md-6 mb-3">
                            <label class="form-label fw-bold">تاريخ التصفية وإخلاء العقار *</label>
                            <input type="date" class="form-control" id="settleDate" value="${Logic.todayISO()}" required>
                        </div>
                        <div class="col-12 col-md-6 mb-3">
                            <label class="form-label fw-bold">مبلغ التأمين المُعاد للمستأجر (ل.س) *</label>
                            <input type="number" class="form-control fw-bold" id="settleRefundAmount" value="${openRels[0].total_deposit}" min="0" step="1" required>
                        </div>
                    </div>
                    <div class="text-end">
                        <button type="submit" class="btn btn-danger"><i class="bi bi-check2-all me-1"></i> تأكيد تصفية الحساب وإغلاق العلاقة</button>
                    </div>
                </form>
            `);

            const relSel = document.getElementById('settleRelId');
            relSel.addEventListener('change', () => {
                const dep = relSel.selectedOptions[0]?.dataset.deposit || 0;
                document.getElementById('settleRefundAmount').value = dep;
            });

            document.getElementById('settleAccountForm').addEventListener('submit', async (e) => {
                e.preventDefault();
                const relId = parseInt(relSel.value, 10);
                const settleDate = document.getElementById('settleDate').value;
                const refunded = Logic.parseIntStrict(document.getElementById('settleRefundAmount').value);

                if (!(await UI.showConfirm('هل أنت متأكد من إتمام التصفية وإغلاق هذه العلاقة الإيجارية؟', 'تأكيد التصفية النهائية', 'نعم، تصفية الحساب', 'danger'))) return;

                try {
                    await DB.Repos.Statements.settleRelation(relId, settleDate, refunded);
                    UI.closeModal();
                    await UI.showAlert('تمت تصفية الحساب وإغلاق العلاقة الإيجارية بنجاح. أصبح العقار متاحاً، وكشف حساب المستأجر جاهزاً لأي عقد مستقبلي جديد.', 'تمت التصفية', 'success');
                    App.renderView('statements');
                } catch (err) {
                    await UI.showAlert(err.message, 'تعذر إتمام التصفية', 'warning');
                }
            });
        },

        async toggleUtilitySplitPaid(splitId, markPaid) {
            if (markPaid) {
                UI.openModal('تأكيد تسديد فاتورة خدمات', `
                    <form id="paySplitForm">
                        <div class="mb-3">
                            <label class="form-label">تاريخ استلام الدفعة من المستأجر *</label>
                            <input type="date" class="form-control" id="splitPaidDate" value="${Logic.todayISO()}" required>
                        </div>
                        <div class="text-end">
                            <button type="submit" class="btn btn-success"><i class="bi bi-check-lg me-1"></i> تأكيد التسديد</button>
                        </div>
                    </form>
                `);
                document.getElementById('paySplitForm').addEventListener('submit', async (e) => {
                    e.preventDefault();
                    const pDate = document.getElementById('splitPaidDate').value || Logic.todayISO();
                    await DB.Repos.Bills.toggleSplitPaid(splitId, true, pDate);
                    UI.closeModal();
                    App.renderView('statements');
                });
            } else {
                if (!(await UI.showConfirm('هل تريد إلغاء وسم التسديد وإعادة هذه الفاتورة إلى حالة "غير مسددة"؟', 'تأكيد التراجع عن التسديد', 'نعم، إعادة لغير مسددة', 'warning'))) return;
                await DB.Repos.Bills.toggleSplitPaid(splitId, false, null);
                App.renderView('statements');
            }
        },

        async toggleMaintPaid(maintId, markPaid) {
            if (markPaid) {
                UI.openModal('تأكيد تسديد عمل صيانة', `
                    <form id="payMaintForm">
                        <div class="mb-3">
                            <label class="form-label">تاريخ استلام مبلغ الصيانة من المستأجر *</label>
                            <input type="date" class="form-control" id="maintPaidDate" value="${Logic.todayISO()}" required>
                        </div>
                        <div class="text-end">
                            <button type="submit" class="btn btn-success"><i class="bi bi-check-lg me-1"></i> تأكيد التسديد</button>
                        </div>
                    </form>
                `);
                document.getElementById('payMaintForm').addEventListener('submit', async (e) => {
                    e.preventDefault();
                    const pDate = document.getElementById('maintPaidDate').value || Logic.todayISO();
                    await DB.Repos.Maintenance.togglePaid(maintId, true, pDate);
                    UI.closeModal();
                    App.renderView('statements');
                });
            } else {
                if (!(await UI.showConfirm('هل تريد إلغاء وسم التسديد وإعادة عمل الصيانة إلى حالة "غير مسدد"؟', 'تأكيد التراجع عن التسديد', 'نعم، إعادة لغير مسدد', 'warning'))) return;
                await DB.Repos.Maintenance.togglePaid(maintId, false, null);
                App.renderView('statements');
            }
        },

        openAddMaintenanceModal(preselectedTenantId = '') {
            const tenants = DB.Repos.Tenants.getAllWithStats();
            if (tenants.length === 0) {
                UI.showAlert('يرجى إضافة مستأجر واحد على الأقل أولاً.', 'تنبيه', 'warning');
                return;
            }

            UI.openModal('إضافة عمل صيانة مترتب على مستأجر', `
                <form id="addMaintForm">
                    <div class="mb-3">
                        <label class="form-label">المستأجر المطلوب *</label>
                        <select class="form-select" id="mTenantId" required>
                            <option value="" ${!preselectedTenantId ? 'selected' : ''} disabled>-- اختر المستأجر --</option>
                            ${tenants.map(t => {
                                const label = App.TenantsView.formatDisplay(t, tenants);
                                return `<option value="${t.id}" ${String(t.id) === String(preselectedTenantId) ? 'selected' : ''}>${label}</option>`;
                            }).join('')}
                        </select>
                    </div>
                    <div class="row">
                        <div class="col-12 col-md-6 mb-3">
                            <label class="form-label">تاريخ الصيانة *</label>
                            <input type="date" class="form-control" id="mDate" value="${Logic.todayISO()}" required>
                        </div>
                        <div class="col-12 col-md-6 mb-3">
                            <label class="form-label">قيمة / مبلغ الصيانة (ل.س) *</label>
                            <input type="number" class="form-control fw-bold" id="mAmount" min="1" step="1" required>
                        </div>
                    </div>
                    <div class="mb-3">
                        <label class="form-label">نوع وتفاصيل الصيانة *</label>
                        <textarea class="form-control" id="mDesc" rows="2" placeholder="مثلاً: صيانة قفل الباب الرئيسي، إصلاح تمديدات صحية..." required></textarea>
                    </div>
                    <div class="form-check mb-3">
                        <input class="form-check-input" type="checkbox" id="mIsPaid">
                        <label class="form-check-label" for="mIsPaid">تم استلام المبلغ وتسديده مباشرة من المستأجر</label>
                    </div>
                    <div class="text-end">
                        <button type="submit" class="btn btn-primary"><i class="bi bi-check-lg me-1"></i> حفظ عمل الصيانة</button>
                    </div>
                </form>
            `);

            document.getElementById('addMaintForm').addEventListener('submit', async (e) => {
                e.preventDefault();
                const tenantId = parseInt(document.getElementById('mTenantId').value, 10);
                const maintDate = document.getElementById('mDate').value;
                const amount = Logic.parseIntStrict(document.getElementById('mAmount').value);
                const description = document.getElementById('mDesc').value.trim();
                const isPaid = document.getElementById('mIsPaid').checked;

                if (!tenantId || !maintDate || amount <= 0 || !description) {
                    await UI.showAlert('يرجى تعبئة جميع الحقول المطلوبة بشكل صحيح.');
                    return;
                }

                await DB.Repos.Maintenance.add({
                    tenant_id: tenantId,
                    maint_date: maintDate,
                    amount,
                    description,
                    is_paid: isPaid,
                    paid_date: isPaid ? maintDate : null
                });

                this.state.tenantId = String(tenantId);
                UI.closeModal();
                App.renderView('statements');
            });
        },

        openMaintenanceListModal(filterTenantId = '') {
            const includeArchived = Boolean(this.state.includeArchived);
            const allMaint = DB.Repos.Maintenance.getAllDetailed(includeArchived);
            const list = filterTenantId
                ? allMaint.filter(m => String(m.tenant_id) === String(filterTenantId))
                : allMaint;

            UI.openModal(filterTenantId ? 'سجل أعمال الصيانة للمستأجر المختار' : 'سجل جميع أعمال الصيانة للمستأجرين', `
                <div class="table-responsive">
                    <table class="table table-sm table-hover align-middle border mb-0">
                        <thead class="table-light">
                            <tr>
                                <th>التاريخ</th>
                                <th>المستأجر</th>
                                <th>التفاصيل</th>
                                <th>المبلغ</th>
                                <th>الحالة</th>
                                <th>إجراءات</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${list.map(m => {
                                const isArchived = Boolean(m.settled_relation_id);
                                const statusHtml = isArchived
                                    ? `<span class="badge bg-secondary">مُصفّاة (أرشيف)</span>`
                                    : (m.is_paid === 1 ? `<span class="badge bg-success">مسددة (${Logic.formatDatePlain(m.paid_date)})</span>` : '<span class="badge bg-danger">غير مسددة</span>');
                                const actionsHtml = isArchived
                                    ? '<span class="text-muted small">مُصفّاة</span>'
                                    : `<button class="btn btn-sm ${m.is_paid === 1 ? 'btn-outline-warning' : 'btn-success'} me-1" onclick="App.StatementsView.toggleMaintFromModal(${m.id}, ${m.is_paid === 0}, '${filterTenantId}')">
                                            ${m.is_paid === 1 ? 'إلغاء التسديد' : 'وسم كمسددة'}
                                       </button>
                                       <button class="btn btn-sm btn-outline-danger" onclick="App.StatementsView.deleteMaintFromModal(${m.id}, '${filterTenantId}')"><i class="bi bi-trash"></i></button>`;
                                return `
                                    <tr>
                                        <td>${Logic.formatDateVisual(m.maint_date)}</td>
                                        <td class="fw-bold">${m.first_name} ${m.father_name} ${m.last_name}</td>
                                        <td>${m.description}</td>
                                        <td class="fw-bold">${Logic.formatSYP(m.amount)}</td>
                                        <td>${statusHtml}</td>
                                        <td class="text-nowrap">${actionsHtml}</td>
                                    </tr>
                                `;
                            }).join('') || '<tr><td colspan="6" class="text-center text-muted py-3">لا توجد أعمال صيانة مسجلة ضمن النطاق الحالي</td></tr>'}
                        </tbody>
                    </table>
                </div>
            `);
        },

        async toggleMaintFromModal(maintId, markPaid, filterTenantId) {
            await DB.Repos.Maintenance.togglePaid(maintId, markPaid, markPaid ? Logic.todayISO() : null);
            this.openMaintenanceListModal(filterTenantId);
            if (App.currentView === 'statements') App.renderView('statements');
        },

        async deleteMaintFromModal(maintId, filterTenantId) {
            if (!(await UI.showConfirm('هل تريد حذف سجل الصيانة هذا نهائياً؟', 'تأكيد حذف صيانة'))) return;
            await DB.Repos.Maintenance.remove(maintId);
            this.openMaintenanceListModal(filterTenantId);
            if (App.currentView === 'statements') App.renderView('statements');
        }
    },

    // ========================================================================
    // 5. وحدة النسخ الاحتياطي والاستعادة
    // ========================================================================
    BackupView: {
        render(container) {
            container.innerHTML = `
                <h4 class="mb-3"><i class="bi bi-database me-1"></i> النسخ الاحتياطي واستعادة البيانات</h4>
                <div class="row g-3">
                    <div class="col-12 col-md-6">
                        <div class="card h-100">
                            <div class="card-body">
                                <h5 class="card-title"><i class="bi bi-download me-1"></i> تصدير قاعدة البيانات</h5>
                                <p class="card-text text-muted">حفظ نسخة كاملة من قاعدة البيانات كملف SQLite على جهازك.</p>
                                <button class="btn btn-primary" id="btnExportDB"><i class="bi bi-file-earmark-arrow-down me-1"></i> تحميل ملف القاعدة (.sqlite)</button>
                            </div>
                        </div>
                    </div>
                    <div class="col-12 col-md-6">
                        <div class="card h-100">
                            <div class="card-body">
                                <h5 class="card-title"><i class="bi bi-upload me-1"></i> استيراد قاعدة البيانات</h5>
                                <p class="card-text text-muted">استبدال القاعدة الحالية بملف SQLite محفوظ مسبقاً (يتم أخذ نسخة احتياطية داخلية تلقائياً قبل الاستبدال).</p>
                                <input type="file" class="form-control mb-2" id="importFileInput" accept=".sqlite,.db">
                                <button class="btn btn-warning" id="btnImportDB"><i class="bi bi-file-earmark-arrow-up me-1"></i> استيراد واستبدال</button>
                            </div>
                        </div>
                    </div>
                </div>
            `;

            document.getElementById('btnExportDB').addEventListener('click', () => DB.exportFile());
            document.getElementById('btnImportDB').addEventListener('click', async () => {
                const file = document.getElementById('importFileInput').files[0];
                if (!file) {
                    await UI.showAlert('يرجى اختيار ملف قاعدة بيانات أولاً.');
                    return;
                }
                if (!(await UI.showConfirm('هل أنت متأكد من استبدال قاعدة البيانات الحالية بالملف المحدد؟', 'تأكيد استيراد قاعدة بيانات', 'استيراد واستبدال', 'warning'))) return;
                try {
                    await DB.importFile(file);
                    await UI.showAlert('تم استيراد قاعدة البيانات بنجاح.', 'تمت العملية', 'success');
                    App.renderView('properties');
                } catch (err) {
                    await UI.showAlert('فشل الاستيراد: ' + err.message);
                }
            });
        }
    },

    // ========================================================================
    // 6. وحدة الاختبارات التلقائية
    // ========================================================================
    TestsView: {
        render(container) {
            const tests = [
                { name: 'حساب نهاية العقد: 1/1 + 1 شهر = 31/1', pass: Logic.calcContractEndDate('2026-01-01', 1) === '2026-01-31' },
                { name: 'حساب نهاية العقد: 15/3 + 6 أشهر = 14/9', pass: Logic.calcContractEndDate('2026-03-15', 6) === '2026-09-14' },
                { name: 'حساب نهاية العقد في سنة كبيسة: 31/1/2024 + 1 شهر = 29/2/2024', pass: Logic.calcContractEndDate('2024-01-31', 1) === '2024-02-29' },
                { name: 'حساب نهاية العقد في سنة غير كبيسة: 31/1/2026 + 1 شهر = 28/2/2026', pass: Logic.calcContractEndDate('2026-01-31', 1) === '2026-02-28' },
                {
                    name: 'تحديد حالات العقد بدقة (قائم للعقد الحالي والمستقبلي / منتهي للسابق)',
                    pass: Logic.getContractStatus({ start_date: '2026-11-01', end_date: '2026-11-30', rel_status: 'مفتوحة' }, '2026-11-13') === 'قائم' &&
                          Logic.getContractStatus({ start_date: '2026-12-01', end_date: '2027-05-31', rel_status: 'مفتوحة' }, '2026-11-13') === 'قائم' &&
                          Logic.getContractStatus({ start_date: '2026-01-01', end_date: '2026-10-31', rel_status: 'مفتوحة' }, '2026-11-13') === 'منتهي'
                },
                {
                    name: 'اكتشاف تداخل التواريخ بدقة',
                    pass: Logic.datesOverlap('2026-01-01', '2026-06-30', '2026-06-30', '2026-12-31') === true &&
                          Logic.datesOverlap('2026-01-01', '2026-06-30', '2026-07-01', '2026-12-31') === false
                },
                {
                    name: 'البحث الذكي (تجاهل التشكيل والهمزات والتاء والياء والأرقام الهندية)',
                    pass: Logic.smartMatch('إبراهيم الأحمد - بناء رقم ١٢', 'ابراهيم الاحمد 12') === true &&
                          Logic.smartMatch('شقة سكنية', 'شقه سكنيه') === true &&
                          Logic.smartMatch('مُحَمَّد عَلِي', 'محمد علي') === true
                },
                { name: 'تنسيق الليرة السورية كأعداد صحيحة بلا كسور', pass: Logic.formatSYP(150000.6) === '150,001 ل.س' },
                {
                    name: 'تحليل دورة الفواتير (سنة + رقم دورة من 1 إلى 6)',
                    pass: (() => {
                        const c1 = Logic.parseBillingCycle('2026-1');
                        const c2 = Logic.parseBillingCycle('2024/01');
                        return c1 && c1.code === '2026-01' && c1.period_start === '2026-01-01' && c1.period_end === '2026-02-28' && c1.total_days === 59 &&
                               c2 && c2.total_days === 60 && Logic.parseBillingCycle('2026-07') === null;
                    })()
                },
                {
                    name: 'خوارزمية الفواتير: الترحيل التلقائي لمستأجر واحد يغطي الدورة بالكامل',
                    pass: (() => {
                        const res = Logic.calculateBillSplits(60000, '2026-01-01', '2026-02-28', [
                            { id: 1, tenant_id: 10, first_name: 'أحمد', father_name: 'محمد', last_name: 'علي', start_date: '2025-01-01', end_date: '2026-12-31' }
                        ]);
                        return res.status === 'posted' && res.splits.length === 1 && res.splits[0].final_amount === 60000;
                    })()
                },
                {
                    name: 'خوارزمية الفواتير: التقسيم النسبي بالأيام وطلب المراجعة عند تعدد المستأجرين',
                    pass: (() => {
                        // دورة 2026-01 (59 يوماً: 31 في كانون الثاني + 28 في شباط)
                        const res = Logic.calculateBillSplits(59000, '2026-01-01', '2026-02-28', [
                            { id: 1, tenant_id: 10, first_name: 'أحمد', father_name: 'علي', last_name: 'حسن', start_date: '2025-01-01', end_date: '2026-01-31' },
                            { id: 2, tenant_id: 20, first_name: 'سعيد', father_name: 'عمر', last_name: 'نور', start_date: '2026-02-01', end_date: '2026-07-31' }
                        ]);
                        return res.status === 'review_required' && res.splits.length === 2 &&
                               res.splits[0].days === 31 && res.splits[0].suggested_amount === 31000 &&
                               res.splits[1].days === 28 && res.splits[1].suggested_amount === 28000;
                    })()
                },
                {
                    name: 'دمج عقدين متتاليين لنفس المستأجر في الدورة الواحدة (ترحيل تلقائي بلا تداخل)',
                    pass: (() => {
                        const res = Logic.calculateBillSplits(59000, '2026-01-01', '2026-02-28', [
                            { id: 1, tenant_id: 10, first_name: 'أحمد', father_name: 'علي', last_name: 'حسن', start_date: '2025-01-01', end_date: '2026-01-31' },
                            { id: 2, tenant_id: 10, first_name: 'أحمد', father_name: 'علي', last_name: 'حسن', start_date: '2026-02-01', end_date: '2026-07-31' }
                        ]);
                        return res.status === 'posted' && res.splits.length === 1 &&
                               res.splits[0].days === 59 && res.splits[0].final_amount === 59000;
                    })()
                },
                {
                    name: 'التحقق الذكي من ثبات التقسيم وعدم طلب إعادة احتساب عند بقاء الفاتورة ضمن فترة العقد المعدلة',
                    pass: (() => {
                        const oldEval = Logic.calculateBillSplits(60000, '2026-01-01', '2026-02-28', [
                            { id: 1, tenant_id: 10, first_name: 'أحمد', father_name: 'علي', last_name: 'حسن', start_date: '2026-01-01', end_date: '2026-06-30' }
                        ]);
                        const newEval = Logic.calculateBillSplits(60000, '2026-01-01', '2026-02-28', [
                            { id: 1, tenant_id: 10, first_name: 'أحمد', father_name: 'علي', last_name: 'حسن', start_date: '2026-01-01', end_date: '2026-04-30' }
                        ]);
                        return Logic.areSplitsEquivalent(oldEval.splits, newEval.splits) === true;
                    })()
                },
                {
                    name: 'صياغة رسالة المطالبة بالأعمدة وتحديد الجنس (السيد/السيدة) والخط أحادي المسافة لواتساب',
                    pass: (() => {
                        const maleMsg = Logic.buildUnpaidClaimText(
                            { first_name: 'محمد أنس', father_name: '', last_name: 'الشامي', gender: 'ذكر' },
                            [
                                { bill_type: 'كهرباء', cycle_code: '2026-04', final_amount: 284000 },
                                { bill_type: 'ماء', cycle_code: '2026-04', final_amount: 5000 }
                            ],
                            [],
                            true
                        );
                        const femaleMsg = Logic.buildUnpaidClaimText(
                            { first_name: 'سارة', father_name: 'أحمد', last_name: 'علي', gender: 'أنثى' },
                            [],
                            [{ description: 'صيانة قفل', amount: 15000 }],
                            false
                        );
                        return maleMsg.startsWith('```\nالسيد:') && maleMsg.endsWith('\n```') &&
                               maleMsg.includes('4-2026') && maleMsg.includes('289,000  ل.س') &&
                               femaleMsg.startsWith('السيدة:');
                    })()
                },
                {
                    name: 'صياغة رسالة تجديد العقد وحساب الإيجار والتأمين والمحاذاة العمودية',
                    pass: (() => {
                        const msg = Logic.buildRenewalClaimText({
                            tenantName: 'فادي الصابوني',
                            gender: 'ذكر',
                            endDateIso: '2026-09-23',
                            monthlyRent: 3000000,
                            months: 6,
                            deposit: 500000
                        }, true);
                        return msg.startsWith('```\nالسيد:   فادي الصابوني') &&
                               msg.includes('23/9/2026') &&
                               msg.includes('18,000,000  ل.س') &&
                               msg.includes('500,000  ل.س') &&
                               msg.includes('18,500,000  ل.س') &&
                               msg.endsWith('\n```');
                    })()
                }
            ];

            container.innerHTML = `
                <h4 class="mb-3"><i class="bi bi-check2-circle me-1"></i> الاختبارات التلقائية للمنطق والحسابات</h4>
                <ul class="list-group">
                    ${tests.map(t => `
                        <li class="list-group-item d-flex justify-content-between align-items-center">
                            <span>${t.name}</span>
                            ${t.pass ? '<span class="badge bg-success">ناجح ✓</span>' : '<span class="badge bg-danger">فاشل ✗</span>'}
                        </li>
                    `).join('')}
                </ul>
            `;
        }
    }
};

document.addEventListener('DOMContentLoaded', () => App.start());
