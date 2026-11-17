/**
 * ============================================================================
 * الوحدة 1: Logic (طبقة المنطق النقي، الحسابات، التواريخ، والنسخ الذكي)
 * ============================================================================
 * هذه الوحدة نقية بالكامل (Pure Functions) ولا تعتمد على قاعدة البيانات،
 * مما يسهل اختبارها وتوسيعها مستقبلاً بأي حسابات مالية أو تقارير.
 */
const Logic = {
    SCHEMA_VERSION: 6,

    // -------------------- 1. معالجة النصوص والأرقام --------------------

    /** تحويل الأرقام الهندية (٠-٩) إلى أرقام قياسية (0-9) */
    normalizeDigits(str) {
        if (str === null || str === undefined) return '';
        return String(str).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
    },

    /** توحيد النص العربي للبحث الذكي (إزالة التشكيل وتوحيد الهمزات والتاء والياء) */
    normalizeArabic(text) {
        if (!text) return '';
        return this.normalizeDigits(String(text))
            .toLowerCase()
            .trim()
            .replace(/[\u064B-\u065F\u0670]/g, '')
            .replace(/[أإآ]/g, 'ا')
            .replace(/ة/g, 'ه')
            .replace(/ى/g, 'ي')
            .replace(/\s+/g, ' ');
    },

    /** مطابقة ذكية بين نص البحث والنص الكامل للسجل */
    smartMatch(haystack, needle) {
        const cleanNeedle = this.normalizeArabic(needle);
        if (!cleanNeedle) return true;
        return this.normalizeArabic(haystack).includes(cleanNeedle);
    },

    /** تنسيق المبالغ المالية بالليرة السورية كأعداد صحيحة بلا كسور */
    formatSYP(amount) {
        const val = Math.round(Number(this.normalizeDigits(amount)) || 0);
        return val.toLocaleString('en-US') + ' ل.س';
    },

    /** استخراج عدد صحيح آمن من المدخلات النصية أو الرقمية */
    parseIntStrict(val) {
        const cleaned = this.normalizeDigits(val).replace(/,/g, '').trim();
        const num = Math.round(Number(cleaned));
        return Number.isFinite(num) ? num : 0;
    },

    /** تهريب علامات التنصيص للاستخدام الآمن داخل سمات HTML */
    escapeAttr(str) {
        return String(str || '')
            .replace(/\\/g, '\\\\')
            .replace(/'/g, "\\'")
            .replace(/"/g, '&quot;');
    },

    // -------------------- 2. حسابات التواريخ والعقود --------------------

    /** تاريخ اليوم بصيغة ISO (YYYY-MM-DD) */
    todayISO() {
        return new Date().toISOString().slice(0, 10);
    },

    /** الطابع الزمني المحلي الحالي بصيغة آمنة لأسماء الملفات (YYYY-MM-DD_HH-MM-SS) */
    nowTimestampForFilename() {
        const now = new Date();
        const pad = n => String(n).padStart(2, '0');
        const datePart = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
        const timePart = `${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
        return `${datePart}_${timePart}`;
    },

    isLeapYear(year) {
        return (year % 4 === 0 && year % 100 !== 0) || (year % 400 === 0);
    },

    daysInMonth(year, month) {
        if (month < 1 || month > 12) return 31;
        const days = [31, this.isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
        return days[month - 1];
    },

    parseISO(isoStr) {
        if (!isoStr || !/^\d{4}-\d{2}-\d{2}$/.test(isoStr)) return null;
        const [y, m, d] = isoStr.split('-').map(Number);
        return { y, m, d };
    },

    toISO(y, m, d) {
        return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    },

    /** عرض التاريخ بصرياً بتنسيق معزول الاتجاه (YYYY/MM/DD) */
    formatDateVisual(isoStr) {
        const p = this.parseISO(isoStr);
        if (!p) return '-';
        return `<span class="date-rtl">${String(p.y).padStart(4, '0')}/${String(p.m).padStart(2, '0')}/${String(p.d).padStart(2, '0')}</span>`;
    },

    /** عرض التاريخ كنص مجرد (YYYY/MM/DD) */
    formatDatePlain(isoStr) {
        const p = this.parseISO(isoStr);
        if (!p) return '-';
        return `${String(p.y).padStart(4, '0')}/${String(p.m).padStart(2, '0')}/${String(p.d).padStart(2, '0')}`;
    },

    /** إضافة عدد من الأيام إلى تاريخ ISO */
    addDaysISO(isoStr, days) {
        const p = this.parseISO(isoStr);
        if (!p) return '';
        const dt = new Date(Date.UTC(p.y, p.m - 1, p.d + days));
        return this.toISO(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
    },

    /** حساب تاريخ نهاية العقد بدقة بناءً على تاريخ البداية وعدد الأشهر */
    calcContractEndDate(startIso, months) {
        const mCount = parseInt(months, 10);
        const p = this.parseISO(startIso);
        if (!p || isNaN(mCount) || mCount < 1) return '';

        const totalMonths = (p.y * 12 + (p.m - 1)) + mCount;
        const targetY = Math.floor(totalMonths / 12);
        const targetM = (totalMonths % 12) + 1;
        const maxDayInTarget = this.daysInMonth(targetY, targetM);

        if (p.d === 1) {
            const endTotal = totalMonths - 1;
            const endY = Math.floor(endTotal / 12);
            const endM = (endTotal % 12) + 1;
            return this.toISO(endY, endM, this.daysInMonth(endY, endM));
        }
        return this.toISO(targetY, targetM, p.d > maxDayInTarget ? maxDayInTarget : p.d - 1);
    },

    /** التحقق من وجود تداخل زمني بين فترتين */
    datesOverlap(s1, e1, s2, e2) {
        return s1 <= e2 && s2 <= e1;
    },

    /** حساب عدد الأيام الشاملة بين تاريخين (شامل البداية والنهاية) */
    daysBetweenInclusive(startIso, endIso) {
        const a = this.parseISO(startIso);
        const b = this.parseISO(endIso);
        if (!a || !b || endIso < startIso) return 0;
        return Math.round((Date.UTC(b.y, b.m - 1, b.d) - Date.UTC(a.y, a.m - 1, a.d)) / 86400000) + 1;
    },

    /** حساب عدد الأيام المتبقية حتى تاريخ محدد */
    daysUntil(targetIso, fromIso = null) {
        const today = fromIso || this.todayISO();
        const a = this.parseISO(today);
        const b = this.parseISO(targetIso);
        if (!a || !b) return 0;
        return Math.round((Date.UTC(b.y, b.m - 1, b.d) - Date.UTC(a.y, a.m - 1, a.d)) / 86400000);
    },

    /** تحديد حالة العقد (قائم / منتهي / مُصفّى) */
    getContractStatus(contract, todayIso = null) {
        const today = todayIso || this.todayISO();
        if (contract.rel_status === 'مُصفّاة') return 'مُصفّى';
        return contract.end_date >= today ? 'قائم' : 'منتهي';
    },

    // -------------------- 3. منطق دورات الفواتير والتقسيم النسبي --------------------

    /**
     * تحليل صيغة الدورة (سنة ورقم دورة من 1 إلى 6، كل دورة = شهرين)
     * يقبل صيغ مثل: "2026-1"، "2026/02"، "2026-06"، أو "1/2026"
     */
    parseBillingCycle(cycleInput) {
        const clean = this.normalizeDigits(String(cycleInput || '')).trim();
        let year = null;
        let cycleNum = null;

        let m = clean.match(/^(\d{4})[-/](\d{1,2})$/);
        if (m) {
            year = parseInt(m[1], 10);
            cycleNum = parseInt(m[2], 10);
        } else {
            m = clean.match(/^(\d{1,2})[-/](\d{4})$/);
            if (m) {
                cycleNum = parseInt(m[1], 10);
                year = parseInt(m[2], 10);
            }
        }

        if (!year || year < 2000 || year > 2100 || !cycleNum || cycleNum < 1 || cycleNum > 6) {
            return null;
        }

        const startMonth = (cycleNum - 1) * 2 + 1;
        const endMonth = startMonth + 1;
        const periodStart = this.toISO(year, startMonth, 1);
        const periodEnd = this.toISO(year, endMonth, this.daysInMonth(year, endMonth));
        const normalizedCode = `${year}-${String(cycleNum).padStart(2, '0')}`;

        return {
            code: normalizedCode,
            year,
            cycle: cycleNum,
            period_start: periodStart,
            period_end: periodEnd,
            total_days: this.daysBetweenInclusive(periodStart, periodEnd)
        };
    },

    /**
     * حساب اقتراح تقسيم الفاتورة بين العقود المتداخلة مع فترة الدورة
     * @param {number} totalAmount إجمالي مبلغ الفاتورة (ل.س)
     * @param {string} periodStart تاريخ بداية الدورة (YYYY-MM-DD)
     * @param {string} periodEnd تاريخ نهاية الدورة (YYYY-MM-DD)
     * @param {Array} propertyContracts عقود العقار شاملة بيانات المستأجر
     */
    calculateBillSplits(totalAmount, periodStart, periodEnd, propertyContracts) {
        const amount = this.parseIntStrict(totalAmount);
        const totalCycleDays = this.daysBetweenInclusive(periodStart, periodEnd);
        if (totalCycleDays <= 0) {
            return { status: 'review_required', reason: 'فترة الدورة غير صالحة', totalCycleDays: 0, occupiedDays: 0, vacantDays: 0, splits: [] };
        }

        let rawOverlaps = [];
        for (const c of propertyContracts) {
            if (!this.datesOverlap(periodStart, periodEnd, c.start_date, c.end_date)) continue;
            const ovStart = c.start_date > periodStart ? c.start_date : periodStart;
            const ovEnd = c.end_date < periodEnd ? c.end_date : periodEnd;
            const days = this.daysBetweenInclusive(ovStart, ovEnd);
            if (days > 0) {
                rawOverlaps.push({
                    contract_id: c.id,
                    tenant_id: c.tenant_id,
                    tenant_name: `${c.first_name} ${c.father_name} ${c.last_name}`,
                    national_id: c.national_id || '',
                    overlap_start: ovStart,
                    overlap_end: ovEnd,
                    days
                });
            }
        }

        // ترتيب حسب بداية التداخل الزمني
        rawOverlaps.sort((a, b) => a.overlap_start.localeCompare(b.overlap_start));

        // دمج الفترات المتتالية أو المتداخلة لنفس المستأجر (نفس tenant_id)
        const overlaps = [];
        for (const r of rawOverlaps) {
            if (overlaps.length === 0) {
                overlaps.push({ ...r });
                continue;
            }
            const last = overlaps[overlaps.length - 1];
            const nextDayAfterLast = this.addDaysISO(last.overlap_end, 1);
            if (last.tenant_id === r.tenant_id && (r.overlap_start <= nextDayAfterLast)) {
                if (r.overlap_end > last.overlap_end) {
                    last.overlap_end = r.overlap_end;
                }
                last.days = this.daysBetweenInclusive(last.overlap_start, last.overlap_end);
                last.contract_id = r.contract_id;
            } else {
                overlaps.push({ ...r });
            }
        }

        // الحالة 1: لا يوجد أي مستأجر خلال فترة الدورة (العقار شاغر طوال الدورة)
        if (overlaps.length === 0) {
            return {
                status: 'review_required',
                reason: 'العقار شاغر طوال فترة الدورة ولا يوجد عقد نشط يغطيها',
                totalCycleDays,
                occupiedDays: 0,
                vacantDays: totalCycleDays,
                splits: []
            };
        }

        const occupiedDays = overlaps.reduce((sum, item) => sum + item.days, 0);
        const vacantDays = Math.max(0, totalCycleDays - occupiedDays);

        // الحالة 2: مستأجر واحد يغطي الدورة بالكامل (أو بعد دمج عقوده المتتالية) -> ترحيل تلقائي مباشرة
        if (overlaps.length === 1 && occupiedDays === totalCycleDays) {
            return {
                status: 'posted',
                reason: 'مستأجر واحد يغطي كامل أيام الدورة',
                totalCycleDays,
                occupiedDays,
                vacantDays: 0,
                splits: [{
                    ...overlaps[0],
                    suggested_amount: amount,
                    final_amount: amount
                }]
            };
        }

        // الحالة 3: تعدد المستأجرين أو وجود أيام شغور جزئية -> اقتراح نسبي + مراجعة يدوية
        let allocatedSum = 0;
        const splits = overlaps.map((item, idx) => {
            let suggested = 0;
            if (idx === overlaps.length - 1 && vacantDays === 0) {
                suggested = Math.max(0, amount - allocatedSum);
            } else {
                suggested = Math.round((amount * item.days) / totalCycleDays);
                allocatedSum += suggested;
            }
            return {
                ...item,
                suggested_amount: suggested,
                final_amount: suggested
            };
        });

        const reason = overlaps.length > 1
            ? `تتداخل الدورة مع ${overlaps.length} مستأجرين (${occupiedDays} يوم إشغال من أصل ${totalCycleDays})`
            : `المستأجر يشغل ${occupiedDays} يوم فقط من أصل ${totalCycleDays} يوم (يوجد ${vacantDays} يوم شاغر)`;

        return {
            status: 'review_required',
            reason,
            totalCycleDays,
            occupiedDays,
            vacantDays,
            splits
        };
    },

    /**
     * مقارنة تقسيمين للتأكد مما إذا تغير التوزيع المالي أو المستأجرون أو الأيام
     */
    areSplitsEquivalent(existingSplits, newSplits) {
        if (existingSplits.length !== newSplits.length) return false;
        const a = [...existingSplits].sort((x, y) => x.tenant_id - y.tenant_id || x.overlap_start.localeCompare(y.overlap_start));
        const b = [...newSplits].sort((x, y) => x.tenant_id - y.tenant_id || x.overlap_start.localeCompare(y.overlap_start));
        for (let i = 0; i < a.length; i++) {
            const d1 = a[i].days_count !== undefined ? a[i].days_count : a[i].days;
            const d2 = b[i].days_count !== undefined ? b[i].days_count : b[i].days;
            if (a[i].tenant_id !== b[i].tenant_id) return false;
            if (a[i].overlap_start !== b[i].overlap_start || a[i].overlap_end !== b[i].overlap_end) return false;
            if (d1 !== d2) return false;
            if (a[i].suggested_amount !== b[i].suggested_amount) return false;
        }
        return true;
    },

    /**
     * تحليل نص ملف CSV الخاص بالفواتير (نوع الفاتورة، الدورة، رقم العداد، القيمة)
     */
    parseBillsCSV(csvText) {
        const cleanText = String(csvText || '').replace(/^\uFEFF/, '');
        const lines = cleanText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
        if (lines.length === 0) return [];

        const sample = lines[0];
        const delimiter = (sample.split(';').length > sample.split(',').length) ? ';' : ',';

        const rows = [];
        lines.forEach((line, index) => {
            const cols = line.split(delimiter).map(c => c.replace(/^["']|["']$/g, '').trim());
            // تخطي سطر الترويسة إن وجد
            if (index === 0 && (cols[0].includes('نوع') || cols[0].toLowerCase().includes('type'))) {
                return;
            }
            rows.push({
                line_number: index + 1,
                raw_type: cols[0] || '',
                raw_cycle: cols[1] || '',
                raw_meter: cols[2] || '',
                raw_amount: cols[3] || ''
            });
        });
        return rows;
    },


    // -------------------- 5. صياغة رسائل المطالبة والنسخ المنسق --------------------

    /**
     * تحويل صيغة الدورة المخزنة (YYYY-DD) إلى صيغة العرض المطلوبة (D-YYYY) مثل 4-2026
     */
    formatCycleDisplay(cycleCode) {
        if (!cycleCode) return '';
        const parts = String(cycleCode).split('-');
        if (parts.length === 2) {
            const year = parts[0];
            const num = parseInt(parts[1], 10);
            return `${isNaN(num) ? parts[1] : num}-${year}`;
        }
        return cycleCode;
    },

    /**
     * بناء نص رسالة المطالبة بتنسيق أعمدة محاذاة بدقة (الآحاد فوق الآحاد والعشرات فوق العشرات)
     * @param {Object} tenant - بيانات المستأجر (first_name, father_name, last_name, gender)
     * @param {Array} unpaidSplits - فواتير الماء والكهرباء غير المسددة
     * @param {Array} unpaidMaint - أعمال الصيانة غير المسددة
     * @param {boolean} wrapMonospace - إحاطة النص بـ ``` لاستخدام الخط أحادي المسافة في WhatsApp
     */
    buildUnpaidClaimText(tenant, unpaidSplits = [], unpaidMaint = [], wrapMonospace = false) {
        const titlePrefix = tenant?.gender === 'أنثى' ? 'السيدة:' : 'السيد:';
        const fullName = `${tenant?.first_name || ''} ${tenant?.father_name || ''} ${tenant?.last_name || ''}`.trim().replace(/\s+/g, ' ');

        const hasBills = unpaidSplits.length > 0;
        const hasMaint = unpaidMaint.length > 0;

        let introLine = 'يرجى تسديد فواتير الماء والكهرباء المُترتبة عليكم وشكراً لكم';
        if (hasBills && hasMaint) {
            introLine = 'يرجى تسديد فواتير الماء والكهرباء وأعمال الصيانة المُترتبة عليكم وشكراً لكم';
        } else if (!hasBills && hasMaint) {
            introLine = 'يرجى تسديد مستحقات أعمال الصيانة المُترتبة عليكم وشكراً لكم';
        }

        const items = [];
        let total = 0;

        for (const s of unpaidSplits) {
            const amt = this.parseIntStrict(s.final_amount);
            total += amt;
            const cycleDisp = this.formatCycleDisplay(s.cycle_code);
            items.push({
                label: `فاتورة ${s.bill_type} دورة ${cycleDisp}`,
                amountStr: Math.round(amt).toLocaleString('en-US')
            });
        }

        for (const m of unpaidMaint) {
            const amt = this.parseIntStrict(m.amount);
            total += amt;
            items.push({
                label: `صيانة: ${m.description}`,
                amountStr: Math.round(amt).toLocaleString('en-US')
            });
        }

        const totalStr = Math.round(total).toLocaleString('en-US');
        const totalLabel = (hasBills && !hasMaint) ? 'مجموع الفواتير' : 'المجموع الإجمالي';

        const maxLabelLen = Math.max(
            totalLabel.length,
            ...items.map(i => i.label.length)
        );
        const maxAmtLen = Math.max(
            totalStr.length,
            ...items.map(i => i.amountStr.length)
        );

        const gapBetween = 5;
        const totalLineWidth = maxLabelLen + gapBetween + maxAmtLen + 5;
        const separatorLine = '_'.repeat(Math.max(38, totalLineWidth));

        const lines = [
            `${titlePrefix}   ${fullName}`,
            'تحية طيبة،',
            introLine,
            ''
        ];

        for (const item of items) {
            const labelPad = ' '.repeat(Math.max(1, maxLabelLen - item.label.length + gapBetween));
            const amtPad = ' '.repeat(Math.max(0, maxAmtLen - item.amountStr.length));
            lines.push(`${item.label}${labelPad}${amtPad}${item.amountStr}  ل.س`);
        }

        lines.push(separatorLine);
        const totalLabelPad = ' '.repeat(Math.max(1, maxLabelLen - totalLabel.length + gapBetween));
        const totalAmtPad = ' '.repeat(Math.max(0, maxAmtLen - totalStr.length));
        lines.push(`${totalLabel}${totalLabelPad}${totalAmtPad}${totalStr}  ل.س`);

        const body = lines.join('\n');
        return wrapMonospace ? '```\n' + body + '\n```' : body;
    },

    /**
     * بناء نص رسالة تجديد العقد بتنسيق أعمدة محاذاة بدقة (الآحاد فوق الآحاد والعشرات فوق العشرات)
     * @param {Object} params - { tenantName, gender, endDateIso, monthlyRent, months, deposit }
     * @param {boolean} wrapMonospace - إحاطة النص بـ ``` لاستخدام الخط أحادي المسافة في WhatsApp
     */
    buildRenewalClaimText(params, wrapMonospace = false) {
        const titlePrefix = params?.gender === 'أنثى' ? 'السيدة:' : 'السيد:';
        const fullName = String(params?.tenantName || '').trim().replace(/\s+/g, ' ');

        const p = this.parseISO(params?.endDateIso);
        const endDateStr = p ? `${p.d}/${p.m}/${p.y}` : String(params?.endDateIso || '');

        const monthlyRent = this.parseIntStrict(params?.monthlyRent);
        const months = Math.max(1, parseInt(params?.months, 10) || 1);
        const deposit = this.parseIntStrict(params?.deposit);
        const rentTotal = monthlyRent * months;
        const grandTotal = rentTotal + deposit;

        const monthlyStr = Math.round(monthlyRent).toLocaleString('en-US');
        const monthsStr = String(months);
        const rentTotalStr = Math.round(rentTotal).toLocaleString('en-US');
        const depositStr = Math.round(deposit).toLocaleString('en-US');
        const grandTotalStr = Math.round(grandTotal).toLocaleString('en-US');

        const labels = [
            'تاريخ انتهاء العقد:',
            'الأجرة الشهرية:',
            'عدد الأشهر:',
            'مبلغ الإيجار:',
            'مبلغ التأمين:',
            'المبلغ الإجمالي:'
        ];
        const maxLabelLen = Math.max(...labels.map(l => l.length));
        const maxAmtLen = Math.max(
            monthlyStr.length,
            rentTotalStr.length,
            depositStr.length,
            grandTotalStr.length
        );

        const gapBetween = 3;
        const totalLineWidth = maxLabelLen + gapBetween + maxAmtLen + 5;
        const separatorLine = '_'.repeat(Math.max(20, totalLineWidth));

        const formatMoneyRow = (label, numStr) => {
            const labelPad = ' '.repeat(Math.max(1, maxLabelLen - label.length + gapBetween));
            const numPad = ' '.repeat(Math.max(0, maxAmtLen - numStr.length));
            return `${label}${labelPad}${numPad}${numStr}  ل.س`;
        };

        const datePad = ' '.repeat(Math.max(1, maxLabelLen - 'تاريخ انتهاء العقد:'.length + gapBetween));
        const monthsPad = ' '.repeat(Math.max(1, maxLabelLen - 'عدد الأشهر:'.length + gapBetween));

        const lines = [
            `${titlePrefix}   ${fullName}`,
            'تحية طيبة،',
            'يرجى تسديد مبلغ الإيجار المُترتب عليكم قبل تاريخ انتهاء العقد وشكراً لكم',
            '',
            `تاريخ انتهاء العقد:${datePad}${endDateStr}`,
            formatMoneyRow('الأجرة الشهرية:', monthlyStr),
            `عدد الأشهر:${monthsPad}${monthsStr}`,
            separatorLine,
            formatMoneyRow('مبلغ الإيجار:', rentTotalStr),
            formatMoneyRow('مبلغ التأمين:', depositStr),
            separatorLine,
            formatMoneyRow('المبلغ الإجمالي:', grandTotalStr)
        ];

        const body = lines.join('\n');
        return wrapMonospace ? '```\n' + body + '\n```' : body;
    },

    /**
     * نسخ نص عادي إلى الحافظة مع بديل احتياطي يعمل على بروتوكول file:// المحلي بدون أخطاء
     */
    async copyPlainTextToClipboard(text) {
        if (!text) return false;
        try {
            if (navigator.clipboard && window.isSecureContext) {
                await navigator.clipboard.writeText(text);
                return true;
            }
        } catch (_) {}

        try {
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.setAttribute('readonly', '');
            ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
            document.body.appendChild(ta);
            ta.focus();
            ta.select();
            ta.setSelectionRange(0, ta.value.length);
            const ok = document.execCommand('copy');
            document.body.removeChild(ta);
            return ok;
        } catch (_) {
            return false;
        }
    },

    // -------------------- 4. النسخ الذكي للجداول --------------------

    async copyTableToClipboard(tableElement) {
        if (!tableElement) return false;

        const rows = Array.from(tableElement.querySelectorAll('tr'))
            .map(tr => {
                const cells = Array.from(tr.querySelectorAll('th, td'));
                if (cells.length === 0) return [];
                const lastCell = cells[cells.length - 1];
                const lastText = lastCell.innerText.trim();
                if (lastText === 'إجراءات' || lastText === 'إجراء' || lastCell.querySelector('button, .btn')) {
                    cells.pop();
                }
                return cells.map(cell => cell.innerText.trim().replace(/\s+/g, ' '));
            })
            .filter(row => row.length > 0 && !(row.length === 1 && (row[0].includes('لا توجد') || row[0].includes('لا يوجد'))));

        if (rows.length <= 1) return false;

        const plainText = rows.map(row => row.join('\t')).join('\n');
        const htmlTable = `<table border="1" dir="rtl" style="border-collapse:collapse;">` +
            rows.map((row, rIdx) => {
                const tag = rIdx === 0 ? 'th' : 'td';
                return '<tr>' + row.map(c => `<${tag} style="padding:4px 8px;border:1px solid #ccc;">${c}</${tag}>`).join('') + '</tr>';
            }).join('') + `</table>`;

        try {
            if (navigator.clipboard && window.ClipboardItem) {
                await navigator.clipboard.write([
                    new ClipboardItem({
                        'text/html': new Blob([htmlTable], { type: 'text/html' }),
                        'text/plain': new Blob([plainText], { type: 'text/plain' })
                    })
                ]);
                return true;
            }
        } catch (_) {}

        try {
            const container = document.createElement('div');
            container.style.cssText = 'position:fixed;left:-9999px;top:0;';
            container.innerHTML = htmlTable;
            document.body.appendChild(container);

            const range = document.createRange();
            range.selectNodeContents(container);
            const selection = window.getSelection();
            selection.removeAllRanges();
            selection.addRange(range);

            const ok = document.execCommand('copy');
            selection.removeAllRanges();
            document.body.removeChild(container);
            if (ok) return true;
        } catch (_) {}

        try {
            const ta = document.createElement('textarea');
            ta.value = plainText;
            ta.style.cssText = 'position:fixed;left:-9999px;';
            document.body.appendChild(ta);
            ta.select();
            const ok = document.execCommand('copy');
            document.body.removeChild(ta);
            return ok;
        } catch (_) {
            return false;
        }
    }
};
