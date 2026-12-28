/**
 * ============================================================================
 * الوحدة 3: UI (مكونات الواجهة المشتركة، النوافذ المنبثقة، والمظهر)
 * ============================================================================
 * توحيد إدارة النوافذ، الرسائل، المظهر الليلي/النهاري، وزر نسخ الجداول
 * لمنع تكرار الكود في جميع الشاشات.
 */
const UI = {
    modalInstance: null,
    dialogInstance: null,

    init() {
        if (typeof bootstrap !== 'undefined') {
            this.modalInstance = new bootstrap.Modal(document.getElementById('appModal'));
            this.dialogInstance = new bootstrap.Modal(document.getElementById('dialogModal'));
        }
        this.initTheme();
        this.syncTableScrollRegions();
        window.addEventListener('resize', () => this.syncTableScrollRegions(), { passive: true });

        // الجداول تُعاد بناؤها عند البحث والتصفية، فأعد ضبط قابلية الوصول بعد كل تغيير.
        let syncTimer = null;
        const scheduleSync = () => {
            clearTimeout(syncTimer);
            syncTimer = setTimeout(() => this.syncTableScrollRegions(), 80);
        };
        const observer = new MutationObserver(scheduleSync);
        ['appContent', 'appModalBody'].forEach(id => {
            const root = document.getElementById(id);
            if (root) observer.observe(root, { childList: true, subtree: true });
        });
    },

    /**
     * يجعل مناطق الجداول القابلة للتمرير أفقيّاً قابلةً للوصول بلوحة المفاتيح،
     * ويضيف تسمية واضحة لها. لا يضيف Tab stop للجداول التي لا تحتاج تمريراً.
     */
    syncTableScrollRegions() {
        document.querySelectorAll('.table-responsive').forEach(el => {
            const scrollable = el.scrollWidth > el.clientWidth + 2;
            if (scrollable) {
                el.setAttribute('tabindex', '0');
                el.setAttribute('role', 'region');
                if (!el.getAttribute('aria-label')) {
                    el.setAttribute('aria-label', 'جدول قابل للتمرير أفقياً');
                    el.dataset.scrollLabel = '1';
                }
            } else {
                el.removeAttribute('tabindex');
                el.removeAttribute('role');
                if (el.dataset.scrollLabel) {
                    el.removeAttribute('aria-label');
                    delete el.dataset.scrollLabel;
                }
            }
        });
    },

    showSystemError(msg) {
        const el = document.getElementById('systemAlert');
        el.innerHTML = `<i class="bi bi-exclamation-triangle-fill me-2"></i> <strong>تنبيه النظام:</strong> ${msg}`;
        el.classList.remove('d-none');
    },

    openModal(title, htmlContent) {
        document.getElementById('appModalTitle').textContent = title;
        document.getElementById('appModalBody').innerHTML = htmlContent;
        this.modalInstance?.show();
        requestAnimationFrame(() => this.syncTableScrollRegions());
    },

    closeModal() {
        this.modalInstance?.hide();
    },

    showAlert(message, title = 'تنبيه', variant = 'danger') {
        return new Promise((resolve) => {
            const icons = {
                success: 'bi-check-circle-fill text-success',
                warning: 'bi-exclamation-triangle-fill text-warning',
                danger: 'bi-exclamation-octagon-fill text-danger'
            };
            document.getElementById('dialogModalTitle').innerHTML = `<i class="bi ${icons[variant] || icons.danger} me-2"></i>${title}`;
            document.getElementById('dialogModalBody').innerHTML = `<p class="mb-0">${message}</p>`;
            document.getElementById('dialogModalFooter').innerHTML = `<button type="button" class="btn btn-primary" id="dlgOkBtn">موافق</button>`;

            const modalEl = document.getElementById('dialogModal');
            const onHidden = () => {
                modalEl.removeEventListener('hidden.bs.modal', onHidden);
                resolve();
            };
            modalEl.addEventListener('hidden.bs.modal', onHidden);
            document.getElementById('dlgOkBtn').onclick = () => this.dialogInstance.hide();
            this.dialogInstance.show();
        });
    },

    showConfirm(message, title = 'تأكيد الإجراء', confirmText = 'نعم، متابعة', confirmVariant = 'danger') {
        return new Promise((resolve) => {
            let result = false;
            document.getElementById('dialogModalTitle').innerHTML = `<i class="bi bi-question-circle-fill text-warning me-2"></i>${title}`;
            document.getElementById('dialogModalBody').innerHTML = `<p class="mb-0">${message}</p>`;
            document.getElementById('dialogModalFooter').innerHTML = `
                <button type="button" class="btn btn-secondary" id="dlgCancelBtn">إلغاء</button>
                <button type="button" class="btn btn-${confirmVariant}" id="dlgConfirmBtn">${confirmText}</button>
            `;

            const modalEl = document.getElementById('dialogModal');
            const onHidden = () => {
                modalEl.removeEventListener('hidden.bs.modal', onHidden);
                resolve(result);
            };
            modalEl.addEventListener('hidden.bs.modal', onHidden);

            document.getElementById('dlgCancelBtn').onclick = () => { result = false; this.dialogInstance.hide(); };
            document.getElementById('dlgConfirmBtn').onclick = () => { result = true; this.dialogInstance.hide(); };
            this.dialogInstance.show();
        });
    },

    async copyTable(tableId) {
        const tbl = document.getElementById(tableId);
        const ok = await Logic.copyTableToClipboard(tbl);
        if (ok) {
            await this.showAlert('تم نسخ الجدول الظاهر بنجاح إلى الحافظة! يمكنك لصقه مباشرة في Excel أو WhatsApp أو أي مستند.', 'تم النسخ بنجاح', 'success');
        } else {
            await this.showAlert('لا توجد صفوف بيانات ظاهرة للنسخ في الجدول الحالي.', 'تنبيه', 'warning');
        }
    },

    initTheme() {
        const saved = localStorage.getItem('app_theme') || 'auto';
        this.applyTheme(saved);
        document.getElementById('themeToggle').addEventListener('click', () => {
            const current = localStorage.getItem('app_theme') || 'auto';
            const next = current === 'auto' ? 'light' : (current === 'light' ? 'dark' : 'auto');
            localStorage.setItem('app_theme', next);
            this.applyTheme(next);
        });

        // إذا كان الاختيار "تلقائي" فتابع تغيّر تفضيل النظام أثناء فتح التطبيق.
        const scheme = window.matchMedia('(prefers-color-scheme: dark)');
        const onSchemeChange = () => {
            if ((localStorage.getItem('app_theme') || 'auto') === 'auto') {
                this.applyTheme('auto');
            }
        };
        if (scheme.addEventListener) scheme.addEventListener('change', onSchemeChange);
        else if (scheme.addListener) scheme.addListener(onSchemeChange);
    },

    applyTheme(mode) {
        const label = document.getElementById('themeLabel');
        const icon = document.getElementById('themeIcon');
        const toggle = document.getElementById('themeToggle');
        let effective = mode;
        let labelText;

        if (mode === 'auto') {
            effective = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
            labelText = 'تلقائي';
        } else {
            labelText = mode === 'dark' ? 'داكن' : 'فاتح';
        }

        document.documentElement.setAttribute('data-bs-theme', effective);

        if (label) label.textContent = labelText;
        if (icon) icon.className = 'bi ' + (mode === 'auto' ? 'bi-circle-half' : (mode === 'dark' ? 'bi-moon-stars' : 'bi-sun'));
        if (toggle) {
            toggle.title = `المظهر الحالي: ${labelText} — اضغط للتبديل`;
            toggle.setAttribute('aria-label', `المظهر الحالي: ${labelText}. اضغط للتبديل`);
        }

        const meta = document.querySelector('meta[name="theme-color"]');
        if (meta) meta.setAttribute('content', effective === 'dark' ? '#0e141b' : '#eef2f7');
    }
};
