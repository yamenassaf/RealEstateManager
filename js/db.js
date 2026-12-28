/**
 * ============================================================================
 * الوحدة 2: DB & Repositories (طبقة قاعدة البيانات SQLite والمستودعات)
 * ============================================================================
 * تفصل هذه الوحدة جميع استعلامات SQL وقواعد السلامة المرجعية عن الواجهة،
 * وتوفر مستودعات نظيفة لكل كائن (Regions, Properties, Meters, Tenants, Contracts, Bills)
 */
const DB = {
    sqlDb: null,
    SQL: null,
    IDB_NAME: 'RealEstateManagerDB',
    IDB_STORE: 'sqlite_backups',
    MAX_BACKUPS: 5,

    async init() {
        if (typeof initSqlJs === 'undefined') {
            throw new Error('ملف مكتبة sql-wasm.js غير موجود في مجلد libs/.');
        }

        if (navigator.storage?.persist) {
            await navigator.storage.persist().catch(() => {});
        }

        if ('locks' in navigator) {
            await new Promise((resolve, reject) => {
                navigator.locks.request('real_estate_app_single_tab_lock', { ifAvailable: true }, async (lock) => {
                    if (!lock) {
                        reject(new Error('التطبيق مفتوح بالفعل في تبويب آخر. يرجى إغلاق التبويب الآخر لتجنب تضارب البيانات.'));
                        return;
                    }
                    resolve();
                    await new Promise(() => {});
                });
            });
        }

        this.SQL = await initSqlJs({ locateFile: file => `./libs/${file}` });

        const savedBytes = await this.loadLatestFromIDB();
        if (savedBytes) {
            this.sqlDb = new this.SQL.Database(savedBytes);
            this.verifyIntegrity();
            this.runMigrations();
        } else {
            this.sqlDb = new this.SQL.Database();
            this.createSchema();
            await this.persist();
        }
    },

    verifyIntegrity() {
        const res = this.sqlDb.exec('PRAGMA integrity_check;');
        const status = res[0]?.values[0]?.[0];
        if (status !== 'ok') {
            throw new Error('فحص سلامة قاعدة البيانات غير سليم: ' + status);
        }
    },

    createUtilityBillsTables() {
        this.sqlDb.run(`
            CREATE TABLE IF NOT EXISTS utility_bills (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                meter_id INTEGER NOT NULL,
                property_id INTEGER NOT NULL,
                bill_type TEXT NOT NULL CHECK(bill_type IN ('ماء', 'كهرباء')),
                cycle_code TEXT NOT NULL,
                period_start TEXT NOT NULL,
                period_end TEXT NOT NULL,
                amount INTEGER NOT NULL CHECK(amount >= 0),
                status TEXT NOT NULL DEFAULT 'review_required' CHECK(status IN ('posted', 'review_required')),
                needs_recalc INTEGER NOT NULL DEFAULT 0,
                review_reason TEXT,
                source TEXT NOT NULL DEFAULT 'manual' CHECK(source IN ('manual', 'csv')),
                created_at TEXT NOT NULL,
                posted_at TEXT,
                UNIQUE(meter_id, cycle_code),
                FOREIGN KEY (meter_id) REFERENCES meters(id) ON DELETE RESTRICT,
                FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE RESTRICT
            );

            CREATE TABLE IF NOT EXISTS utility_bill_splits (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                bill_id INTEGER NOT NULL,
                contract_id INTEGER,
                tenant_id INTEGER NOT NULL,
                overlap_start TEXT NOT NULL,
                overlap_end TEXT NOT NULL,
                days_count INTEGER NOT NULL CHECK(days_count >= 0),
                suggested_amount INTEGER NOT NULL CHECK(suggested_amount >= 0),
                final_amount INTEGER NOT NULL CHECK(final_amount >= 0),
                is_paid INTEGER NOT NULL DEFAULT 0 CHECK(is_paid IN (0, 1)),
                paid_date TEXT,
                FOREIGN KEY (bill_id) REFERENCES utility_bills(id) ON DELETE CASCADE,
                FOREIGN KEY (contract_id) REFERENCES contracts(id) ON DELETE SET NULL,
                FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE RESTRICT
            );

            CREATE TABLE IF NOT EXISTS tenant_maintenance (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                tenant_id INTEGER NOT NULL,
                maint_date TEXT NOT NULL,
                description TEXT NOT NULL,
                amount INTEGER NOT NULL CHECK(amount >= 0),
                is_paid INTEGER NOT NULL DEFAULT 0 CHECK(is_paid IN (0, 1)),
                paid_date TEXT,
                settled_relation_id INTEGER,
                created_at TEXT NOT NULL,
                FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE RESTRICT
            );
        `);
    },

    createSchema() {
        this.sqlDb.run(`
            PRAGMA foreign_keys = ON;

            CREATE TABLE IF NOT EXISTS meta (
                key TEXT PRIMARY KEY,
                value TEXT
            );
            INSERT OR REPLACE INTO meta (key, value) VALUES ('schema_version', '${Logic.SCHEMA_VERSION}');

            CREATE TABLE IF NOT EXISTS regions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL UNIQUE
            );

            CREATE TABLE IF NOT EXISTS properties (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                description TEXT NOT NULL,
                gov_number TEXT,
                region_id INTEGER NOT NULL,
                prop_type TEXT NOT NULL CHECK(prop_type IN ('سكني', 'تجاري')),
                status TEXT NOT NULL DEFAULT 'متاح للتأجير' CHECK(status IN ('متاح للتأجير', 'غير متاح')),
                FOREIGN KEY (region_id) REFERENCES regions(id) ON DELETE RESTRICT
            );

            CREATE TABLE IF NOT EXISTS meters (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                property_id INTEGER NOT NULL,
                meter_type TEXT NOT NULL CHECK(meter_type IN ('ماء', 'كهرباء')),
                meter_number TEXT NOT NULL,
                note TEXT,
                UNIQUE(meter_type, meter_number),
                FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS tenants (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                national_id TEXT NOT NULL UNIQUE,
                first_name TEXT NOT NULL,
                last_name TEXT NOT NULL,
                father_name TEXT NOT NULL,
                mother_name TEXT NOT NULL,
                gender TEXT NOT NULL CHECK(gender IN ('ذكر', 'أنثى')),
                birth_place TEXT,
                birth_date TEXT,
                registry_no TEXT,
                grant_date TEXT,
                secretariat TEXT,
                phone TEXT,
                notes TEXT,
                status TEXT NOT NULL DEFAULT 'نشط' CHECK(status IN ('نشط', 'غير نشط'))
            );

            CREATE TABLE IF NOT EXISTS relations (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                tenant_id INTEGER NOT NULL,
                property_id INTEGER NOT NULL,
                status TEXT NOT NULL DEFAULT 'مفتوحة' CHECK(status IN ('مفتوحة', 'مُصفّاة')),
                created_at TEXT NOT NULL,
                settled_at TEXT,
                refunded_deposit INTEGER NOT NULL DEFAULT 0,
                FOREIGN KEY (tenant_id) REFERENCES tenants(id),
                FOREIGN KEY (property_id) REFERENCES properties(id)
            );

            CREATE TABLE IF NOT EXISTS contracts (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                relation_id INTEGER NOT NULL,
                property_id INTEGER NOT NULL,
                tenant_id INTEGER NOT NULL,
                start_date TEXT NOT NULL,
                months INTEGER NOT NULL CHECK(months > 0),
                end_date TEXT NOT NULL,
                original_end_date TEXT NOT NULL,
                monthly_rent INTEGER NOT NULL CHECK(monthly_rent >= 0),
                total_rent INTEGER NOT NULL CHECK(total_rent >= 0),
                deposit INTEGER NOT NULL DEFAULT 0 CHECK(deposit >= 0),
                notes TEXT,
                terminated_early INTEGER NOT NULL DEFAULT 0,
                FOREIGN KEY (relation_id) REFERENCES relations(id),
                FOREIGN KEY (property_id) REFERENCES properties(id),
                FOREIGN KEY (tenant_id) REFERENCES tenants(id)
            );
        `);
        this.createUtilityBillsTables();
    },

    runMigrations() {
        const res = this.query("SELECT value FROM meta WHERE key = 'schema_version'");
        const currentVer = res.length ? parseInt(res[0].value, 10) : 1;
        if (currentVer < Logic.SCHEMA_VERSION) {
            this.sqlDb.run('BEGIN TRANSACTION;');
            try {
                if (currentVer < 3) {
                    const tableInfo = this.query("PRAGMA table_info(properties)");
                    if (tableInfo.some(col => col.name === 'status_changed_at')) {
                        this.sqlDb.run(`
                            CREATE TABLE properties_new (
                                id INTEGER PRIMARY KEY AUTOINCREMENT,
                                description TEXT NOT NULL,
                                gov_number TEXT,
                                region_id INTEGER NOT NULL,
                                prop_type TEXT NOT NULL CHECK(prop_type IN ('سكني', 'تجاري')),
                                status TEXT NOT NULL DEFAULT 'متاح للتأجير' CHECK(status IN ('متاح للتأجير', 'غير متاح')),
                                FOREIGN KEY (region_id) REFERENCES regions(id) ON DELETE RESTRICT
                            );
                            INSERT INTO properties_new (id, description, gov_number, region_id, prop_type, status)
                            SELECT id, description, gov_number, region_id, prop_type, status FROM properties;
                            DROP TABLE properties;
                            ALTER TABLE properties_new RENAME TO properties;
                        `);
                    }
                    this.sqlDb.run('DROP TABLE IF EXISTS contract_logs;');
                }
                if (currentVer < 4) {
                    this.createUtilityBillsTables();
                }
                if (currentVer < 5) {
                    const splitCols = this.query("PRAGMA table_info(utility_bill_splits)");
                    if (!splitCols.some(c => c.name === 'is_paid')) {
                        this.sqlDb.run("ALTER TABLE utility_bill_splits ADD COLUMN is_paid INTEGER NOT NULL DEFAULT 0 CHECK(is_paid IN (0, 1));");
                    }
                    if (!splitCols.some(c => c.name === 'paid_date')) {
                        this.sqlDb.run("ALTER TABLE utility_bill_splits ADD COLUMN paid_date TEXT;");
                    }
                    this.sqlDb.run(`
                        CREATE TABLE IF NOT EXISTS tenant_maintenance (
                            id INTEGER PRIMARY KEY AUTOINCREMENT,
                            tenant_id INTEGER NOT NULL,
                            maint_date TEXT NOT NULL,
                            description TEXT NOT NULL,
                            amount INTEGER NOT NULL CHECK(amount >= 0),
                            is_paid INTEGER NOT NULL DEFAULT 0 CHECK(is_paid IN (0, 1)),
                            paid_date TEXT,
                            created_at TEXT NOT NULL,
                            FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE RESTRICT
                        );
                    `);
                }
                if (currentVer < 6) {
                    const relCols = this.query("PRAGMA table_info(relations)");
                    if (!relCols.some(col => col.name === 'refunded_deposit')) {
                        this.sqlDb.run("ALTER TABLE relations ADD COLUMN refunded_deposit INTEGER NOT NULL DEFAULT 0;");
                    }
                    const maintCols = this.query("PRAGMA table_info(tenant_maintenance)");
                    if (!maintCols.some(col => col.name === 'settled_relation_id')) {
                        this.sqlDb.run("ALTER TABLE tenant_maintenance ADD COLUMN settled_relation_id INTEGER;");
                    }
                }
                this.sqlDb.run(`UPDATE meta SET value = '${Logic.SCHEMA_VERSION}' WHERE key = 'schema_version'`);
                this.sqlDb.run('COMMIT;');
            } catch (e) {
                this.sqlDb.run('ROLLBACK;');
                throw e;
            }
        }
    },

    // -------------------- أدوات الاستعلام والتنفيذ الأساسية --------------------

    query(sql, params = []) {
        const stmt = this.sqlDb.prepare(sql);
        stmt.bind(params);
        const rows = [];
        while (stmt.step()) rows.push(stmt.getAsObject());
        stmt.free();
        return rows;
    },

    queryOne(sql, params = []) {
        return this.query(sql, params)[0] || null;
    },

    async execute(sql, params = []) {
        this.sqlDb.run('PRAGMA foreign_keys = ON;');
        const stmt = this.sqlDb.prepare(sql);
        stmt.run(params);
        stmt.free();
        await this.persist();
    },

    async transaction(callback) {
        this.sqlDb.run('PRAGMA foreign_keys = ON;');
        this.sqlDb.run('BEGIN TRANSACTION;');
        try {
            callback();
            this.sqlDb.run('COMMIT;');
            await this.persist();
        } catch (err) {
            this.sqlDb.run('ROLLBACK;');
            throw err;
        }
    },

    // -------------------- التخزين التلقائي في IndexedDB --------------------

    openIDB() {
        return new Promise((resolve, reject) => {
            const req = indexedDB.open(this.IDB_NAME, 1);
            req.onupgradeneeded = e => {
                const db = e.target.result;
                if (!db.objectStoreNames.contains(this.IDB_STORE)) {
                    db.createObjectStore(this.IDB_STORE, { keyPath: 'id', autoIncrement: true });
                }
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
        });
    },

    async persist() {
        const data = this.sqlDb.export();
        const idb = await this.openIDB();
        return new Promise((resolve, reject) => {
            const tx = idb.transaction(this.IDB_STORE, 'readwrite');
            const store = tx.objectStore(this.IDB_STORE);
            store.add({ timestamp: Date.now(), data });

            const getAllKeys = store.getAllKeys();
            getAllKeys.onsuccess = () => {
                const keys = getAllKeys.result;
                if (keys.length > this.MAX_BACKUPS) {
                    keys.slice(0, keys.length - this.MAX_BACKUPS).forEach(k => store.delete(k));
                }
            };
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
        });
    },

    async loadLatestFromIDB() {
        const idb = await this.openIDB();
        return new Promise((resolve, reject) => {
            const tx = idb.transaction(this.IDB_STORE, 'readonly');
            const req = tx.objectStore(this.IDB_STORE).getAll();
            req.onsuccess = () => {
                const items = req.result;
                resolve(items && items.length > 0 ? items[items.length - 1].data : null);
            };
            req.onerror = () => reject(req.error);
        });
    },

    exportFile() {
        const blob = new Blob([this.sqlDb.export()], { type: 'application/x-sqlite3' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `properties_backup_${Logic.nowTimestampForFilename()}.sqlite`;
        a.click();
        URL.revokeObjectURL(url);
    },

    async importFile(file) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const testDb = new this.SQL.Database(bytes);
        if (testDb.exec('PRAGMA integrity_check;')[0]?.values[0]?.[0] !== 'ok') {
            throw new Error('الملف المرفوع تالف أو ليس قاعدة بيانات SQLite صالحة.');
        }
        if (!testDb.exec("SELECT value FROM meta WHERE key = 'schema_version'")[0]?.values[0]?.[0]) {
            throw new Error('ملف قاعدة البيانات لا يحتوي على رقم إصدار المخطط.');
        }
        await this.persist();
        this.sqlDb = testDb;
        this.runMigrations();
        await this.persist();
    },

    // ========================================================================
    // مستودعات الكيانات (Entity Repositories)
    // ========================================================================
    Repos: {
        Regions: {
            getAll() {
                return DB.query('SELECT * FROM regions ORDER BY name');
            },
            async add(name) {
                await DB.execute('INSERT INTO regions (name) VALUES (?)', [name]);
            },
            async update(id, name) {
                await DB.execute('UPDATE regions SET name = ? WHERE id = ?', [name, id]);
            },
            async remove(id) {
                await DB.execute('DELETE FROM regions WHERE id = ?', [id]);
            }
        },

        Properties: {
            getAllWithStats(todayIso) {
                return DB.query(`
                    SELECT p.*, r.name AS region_name,
                           (SELECT COUNT(*) FROM contracts c WHERE c.property_id = p.id) AS total_contracts_count,
                           (SELECT MAX(c.end_date) FROM contracts c
                            JOIN relations rel ON c.relation_id = rel.id
                            WHERE c.property_id = p.id AND rel.status = 'مفتوحة' AND c.end_date >= ?) AS furthest_end_date
                    FROM properties p
                    JOIN regions r ON p.region_id = r.id
                    ORDER BY p.id DESC
                `, [todayIso]);
            },
            getAvailable() {
                return DB.query("SELECT * FROM properties WHERE status = 'متاح للتأجير' ORDER BY description");
            },
            getById(id) {
                return DB.queryOne('SELECT * FROM properties WHERE id = ?', [id]);
            },
            findByDescription(desc, excludeId = -1) {
                return DB.query('SELECT id FROM properties WHERE description = ? AND id != ?', [desc, excludeId]);
            },
            hasActiveContracts(propId, todayIso) {
                return DB.query('SELECT id FROM contracts WHERE property_id = ? AND end_date >= ?', [propId, todayIso]).length > 0;
            },
            contractsCount(propId) {
                return DB.queryOne('SELECT COUNT(*) AS c FROM contracts WHERE property_id = ?', [propId]).c;
            },
            async save(data, id = null) {
                if (id) {
                    await DB.execute(
                        'UPDATE properties SET description=?, gov_number=?, region_id=?, prop_type=?, status=? WHERE id=?',
                        [data.description, data.gov_number, data.region_id, data.prop_type, data.status, id]
                    );
                } else {
                    await DB.execute(
                        'INSERT INTO properties (description, gov_number, region_id, prop_type, status) VALUES (?, ?, ?, ?, ?)',
                        [data.description, data.gov_number, data.region_id, data.prop_type, data.status]
                    );
                }
            },
            async remove(id) {
                await DB.execute('DELETE FROM properties WHERE id = ?', [id]);
            }
        },

        Meters: {
            getAllWithProperty() {
                return DB.query(`
                    SELECT m.*, p.description AS prop_desc, p.status AS prop_status
                    FROM meters m
                    JOIN properties p ON m.property_id = p.id
                    ORDER BY m.meter_type, m.meter_number
                `);
            },
            getByProperty(propId) {
                return DB.query('SELECT * FROM meters WHERE property_id = ?', [propId]);
            },
            findByTypeAndNumber(meterType, meterNumber) {
                return DB.queryOne(`
                    SELECT m.*, p.description AS prop_desc
                    FROM meters m
                    JOIN properties p ON m.property_id = p.id
                    WHERE m.meter_type = ? AND m.meter_number = ?
                `, [meterType, meterNumber]);
            },
            async add(propId, meterType, meterNumber, note) {
                await DB.execute(
                    'INSERT INTO meters (property_id, meter_type, meter_number, note) VALUES (?, ?, ?, ?)',
                    [propId, meterType, meterNumber, note]
                );
            },
            async remove(id) {
                await DB.execute('DELETE FROM meters WHERE id = ?', [id]);
            }
        },

        Tenants: {
            getAllWithStats() {
                return DB.query(`
                    SELECT t.*, (SELECT COUNT(*) FROM contracts c WHERE c.tenant_id = t.id) AS contracts_count
                    FROM tenants t
                    ORDER BY t.first_name, t.last_name
                `);
            },
            getActive() {
                return DB.query("SELECT * FROM tenants WHERE status = 'نشط' ORDER BY first_name");
            },
            getById(id) {
                return DB.queryOne('SELECT * FROM tenants WHERE id = ?', [id]);
            },
            hasOpenRelations(tenantId) {
                return DB.query("SELECT id FROM relations WHERE tenant_id = ? AND status = 'مفتوحة'", [tenantId]).length > 0;
            },
            contractsCount(tenantId) {
                return DB.queryOne('SELECT COUNT(*) AS c FROM contracts WHERE tenant_id = ?', [tenantId]).c;
            },
            async save(params, id = null) {
                if (id) {
                    await DB.execute(
                        `UPDATE tenants SET national_id=?, first_name=?, last_name=?, father_name=?, mother_name=?, gender=?, birth_place=?, birth_date=?, registry_no=?, grant_date=?, secretariat=?, phone=?, notes=?, status=? WHERE id=?`,
                        [...params, id]
                    );
                } else {
                    await DB.execute(
                        `INSERT INTO tenants (national_id, first_name, last_name, father_name, mother_name, gender, birth_place, birth_date, registry_no, grant_date, secretariat, phone, notes, status) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
                        params
                    );
                }
            },
            async remove(id) {
                await DB.execute('DELETE FROM tenants WHERE id = ?', [id]);
            }
        },

        Contracts: {
            getAllDetailed() {
                return DB.query(`
                    SELECT c.*, p.description AS prop_desc, t.first_name, t.father_name, t.last_name, t.national_id, r.status AS rel_status,
                           (SELECT c2.id FROM contracts c2 WHERE c2.property_id = c.property_id ORDER BY c2.end_date DESC, c2.id DESC LIMIT 1) AS latest_contract_id
                    FROM contracts c
                    JOIN properties p ON c.property_id = p.id
                    JOIN tenants t ON c.tenant_id = t.id
                    JOIN relations r ON c.relation_id = r.id
                    ORDER BY c.end_date DESC
                `);
            },
            getOpenLatestForRenewals() {
                return DB.query(`
                    SELECT c.*, p.description AS prop_desc, t.first_name, t.father_name, t.last_name, r.status AS rel_status
                    FROM contracts c
                    JOIN properties p ON c.property_id = p.id
                    JOIN tenants t ON c.tenant_id = t.id
                    JOIN relations r ON c.relation_id = r.id
                    WHERE r.status = 'مفتوحة'
                      AND c.id = (SELECT id FROM contracts c2 WHERE c2.relation_id = c.relation_id ORDER BY c2.end_date DESC, c2.id DESC LIMIT 1)
                    ORDER BY c.end_date ASC
                `);
            },
            getDetailedById(id) {
                return DB.queryOne(`
                    SELECT c.*, p.description AS prop_desc, t.first_name, t.father_name, t.last_name, r.status AS rel_status
                    FROM contracts c
                    JOIN properties p ON c.property_id = p.id
                    JOIN tenants t ON c.tenant_id = t.id
                    JOIN relations r ON c.relation_id = r.id
                    WHERE c.id = ?
                `, [id]);
            },
            getByPropertyDetailed(propId) {
                return DB.query(`
                    SELECT c.*, t.first_name, t.father_name, t.last_name, t.national_id
                    FROM contracts c
                    JOIN tenants t ON c.tenant_id = t.id
                    WHERE c.property_id = ?
                    ORDER BY c.start_date ASC
                `, [propId]);
            },
            getPropertyDates(propId, excludeContractId = -1) {
                return DB.query('SELECT start_date, end_date FROM contracts WHERE property_id = ? AND id != ?', [propId, excludeContractId]);
            },
            getLatestIdForProperty(propId) {
                return DB.queryOne('SELECT id FROM contracts WHERE property_id = ? ORDER BY end_date DESC, id DESC LIMIT 1', [propId])?.id || null;
            },
            async create(data) {
                await DB.transaction(() => {
                    let rel = DB.queryOne("SELECT id FROM relations WHERE tenant_id = ? AND property_id = ? AND status = 'مفتوحة'", [data.tenant_id, data.property_id]);
                    let relId = rel ? rel.id : null;
                    if (!relId) {
                        DB.sqlDb.run("INSERT INTO relations (tenant_id, property_id, status, created_at) VALUES (?, ?, 'مفتوحة', ?)", [data.tenant_id, data.property_id, Logic.todayISO()]);
                        relId = DB.queryOne('SELECT last_insert_rowid() AS id').id;
                    }
                    DB.sqlDb.run(`
                        INSERT INTO contracts (relation_id, property_id, tenant_id, start_date, months, end_date, original_end_date, monthly_rent, total_rent, deposit, notes)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    `, [relId, data.property_id, data.tenant_id, data.start_date, data.months, data.end_date, data.end_date, data.monthly_rent, data.total_rent, data.deposit, data.notes]);
                    DB.Repos.Bills.evaluateRecalcForProperty(data.property_id);
                });
            },
            async update(id, data) {
                const existing = this.getDetailedById(id);
                await DB.transaction(() => {
                    DB.sqlDb.run(`
                        UPDATE contracts
                        SET start_date=?, months=?, end_date=?, original_end_date=?, monthly_rent=?, total_rent=?, deposit=?, notes=?
                        WHERE id=?
                    `, [data.start_date, data.months, data.end_date, data.end_date, data.monthly_rent, data.total_rent, data.deposit, data.notes, id]);

                    // فحص ذكي للفواتير المرتبطة بالعقار: لا يُطلب إعادة الاحتساب إلا إذا تغير التوزيع الفعلي أو خرج جزء من الفاتورة عن مدة العقد
                    if (existing && (existing.start_date !== data.start_date || existing.end_date !== data.end_date)) {
                        DB.Repos.Bills.evaluateRecalcForProperty(existing.property_id);
                    }
                });
            },
            async remove(contract) {
                await DB.transaction(() => {
                    DB.sqlDb.run('DELETE FROM contracts WHERE id = ?', [contract.id]);
                    const rem = DB.queryOne('SELECT COUNT(*) AS cnt FROM contracts WHERE relation_id = ?', [contract.relation_id]).cnt;
                    if (rem === 0) {
                        DB.sqlDb.run('DELETE FROM relations WHERE id = ?', [contract.relation_id]);
                    }
                    DB.Repos.Bills.evaluateRecalcForProperty(contract.property_id);
                });
            }
        },

        // ====================================================================
        // مستودع فواتير الماء والكهرباء والتقسيمات (Utility Bills Repository)
        // ====================================================================
        Bills: {
            getAllDetailed() {
                return DB.query(`
                    SELECT b.*, m.meter_number, p.description AS prop_desc,
                           (SELECT COUNT(*) FROM utility_bill_splits s WHERE s.bill_id = b.id) AS splits_count
                    FROM utility_bills b
                    JOIN meters m ON b.meter_id = m.id
                    JOIN properties p ON b.property_id = p.id
                    ORDER BY b.cycle_code DESC, b.id DESC
                `);
            },
            getById(id) {
                return DB.queryOne(`
                    SELECT b.*, m.meter_number, p.description AS prop_desc
                    FROM utility_bills b
                    JOIN meters m ON b.meter_id = m.id
                    JOIN properties p ON b.property_id = p.id
                    WHERE b.id = ?
                `, [id]);
            },
            getSplits(billId) {
                return DB.query(`
                    SELECT s.*, t.first_name, t.father_name, t.last_name, t.national_id
                    FROM utility_bill_splits s
                    JOIN tenants t ON s.tenant_id = t.id
                    WHERE s.bill_id = ?
                    ORDER BY s.overlap_start ASC
                `, [billId]);
            },
            existsByMeterAndCycle(meterId, cycleCode) {
                return Boolean(DB.queryOne('SELECT id FROM utility_bills WHERE meter_id = ? AND cycle_code = ?', [meterId, cycleCode]));
            },
            insertBillInternal(billData, splitEval) {
                const nowIso = Logic.todayISO();
                const postedAt = splitEval.status === 'posted' ? nowIso : null;
                DB.sqlDb.run(`
                    INSERT INTO utility_bills (meter_id, property_id, bill_type, cycle_code, period_start, period_end, amount, status, needs_recalc, review_reason, source, created_at, posted_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)
                `, [
                    billData.meter_id,
                    billData.property_id,
                    billData.bill_type,
                    billData.cycle_code,
                    billData.period_start,
                    billData.period_end,
                    billData.amount,
                    splitEval.status,
                    splitEval.reason,
                    billData.source || 'manual',
                    nowIso,
                    postedAt
                ]);
                const billId = DB.queryOne('SELECT last_insert_rowid() AS id').id;

                for (const sp of splitEval.splits) {
                    DB.sqlDb.run(`
                        INSERT INTO utility_bill_splits (bill_id, contract_id, tenant_id, overlap_start, overlap_end, days_count, suggested_amount, final_amount)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    `, [billId, sp.contract_id, sp.tenant_id, sp.overlap_start, sp.overlap_end, sp.days, sp.suggested_amount, sp.final_amount]);
                }
                return billId;
            },
            async createWithAutoSplit(billData) {
                let createdId = null;
                await DB.transaction(() => {
                    const contracts = DB.Repos.Contracts.getByPropertyDetailed(billData.property_id);
                    const splitEval = Logic.calculateBillSplits(billData.amount, billData.period_start, billData.period_end, contracts);
                    createdId = this.insertBillInternal(billData, splitEval);
                });
                return createdId;
            },
            async importBatch(validRecords) {
                let postedCount = 0;
                let reviewCount = 0;
                await DB.transaction(() => {
                    for (const rec of validRecords) {
                        const contracts = DB.Repos.Contracts.getByPropertyDetailed(rec.property_id);
                        const splitEval = Logic.calculateBillSplits(rec.amount, rec.period_start, rec.period_end, contracts);
                        this.insertBillInternal({ ...rec, source: 'csv' }, splitEval);
                        if (splitEval.status === 'posted') postedCount++;
                        else reviewCount++;
                    }
                });
                return { postedCount, reviewCount };
            },
            async approveSplits(billId, customSplits) {
                const nowIso = Logic.todayISO();
                await DB.transaction(() => {
                    const oldSplits = DB.query('SELECT tenant_id, is_paid, paid_date FROM utility_bill_splits WHERE bill_id = ?', [billId]);
                    const paidMap = new Map();
                    for (const os of oldSplits) {
                        if (os.is_paid === 1) paidMap.set(os.tenant_id, os.paid_date);
                    }
                    DB.sqlDb.run('DELETE FROM utility_bill_splits WHERE bill_id = ?', [billId]);
                    for (const sp of customSplits) {
                        const wasPaid = paidMap.has(sp.tenant_id) ? 1 : 0;
                        const pDate = wasPaid ? paidMap.get(sp.tenant_id) : null;
                        DB.sqlDb.run(`
                            INSERT INTO utility_bill_splits (bill_id, contract_id, tenant_id, overlap_start, overlap_end, days_count, suggested_amount, final_amount, is_paid, paid_date)
                            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        `, [billId, sp.contract_id || null, sp.tenant_id, sp.overlap_start, sp.overlap_end, sp.days_count, sp.suggested_amount, sp.final_amount, wasPaid, pDate]);
                    }
                    DB.sqlDb.run(`
                        UPDATE utility_bills
                        SET status = 'posted', needs_recalc = 0, posted_at = ?
                        WHERE id = ?
                    `, [nowIso, billId]);
                });
            },
            async toggleSplitPaid(splitId, isPaid, paidDate = null) {
                const pDate = isPaid ? (paidDate || Logic.todayISO()) : null;
                await DB.execute(
                    'UPDATE utility_bill_splits SET is_paid = ?, paid_date = ? WHERE id = ?',
                    [isPaid ? 1 : 0, pDate, splitId]
                );
            },
            evaluateRecalcForProperty(propertyId) {
                const bills = DB.query('SELECT * FROM utility_bills WHERE property_id = ?', [propertyId]);
                const contracts = DB.Repos.Contracts.getByPropertyDetailed(propertyId);
                for (const b of bills) {
                    const currentSplits = this.getSplits(b.id);
                    const newEval = Logic.calculateBillSplits(b.amount, b.period_start, b.period_end, contracts);
                    // الحفاظ على الإسناد اليدوي للمستأجر في فاتورة شاغرة فقط، دون تغيير سلوك الفواتير الأخرى
                    const hasManualVacancySplit =
                        newEval.splits.length === 0 &&
                        b.status === 'posted' &&
                        b.review_reason === newEval.reason &&
                        currentSplits.some(s => s.contract_id === null);
                    const isSame = hasManualVacancySplit || Logic.areSplitsEquivalent(currentSplits, newEval.splits);
                    if (!isSame) {
                        // تحويل الفاتورة المتأثرة تلقائياً إلى حالة بانتظار المراجعة
                        DB.sqlDb.run(`
                            UPDATE utility_bills
                            SET needs_recalc = 1, status = 'review_required', review_reason = ?
                            WHERE id = ?
                        `, [newEval.reason, b.id]);
                    } else {
                        // إذا بقيت الفاتورة مغطاة بالكامل بنفس المستأجر ونفس التوزيع المالي، لا نطلب إعادة احتساب
                        DB.sqlDb.run(`
                            UPDATE utility_bills
                            SET needs_recalc = 0
                            WHERE id = ?
                        `, [b.id]);
                    }
                }
            },
            async refreshSplitsFromCurrentContracts(billId) {
                const bill = this.getById(billId);
                if (!bill) return;
                await DB.transaction(() => {
                    const contracts = DB.Repos.Contracts.getByPropertyDetailed(bill.property_id);
                    const splitEval = Logic.calculateBillSplits(bill.amount, bill.period_start, bill.period_end, contracts);
                    // لا نحذف الإسناد اليدوي لمستأجر في فاتورة شاغرة ما دامت الدورة بلا عقد يغطيها
                    const existingSplits = this.getSplits(billId);
                    const hasManualVacancySplit =
                        splitEval.splits.length === 0 &&
                        bill.status === 'posted' &&
                        bill.review_reason === splitEval.reason &&
                        existingSplits.some(s => s.contract_id === null);
                    if (hasManualVacancySplit) {
                        DB.sqlDb.run(`
                            UPDATE utility_bills
                            SET review_reason = ?
                            WHERE id = ?
                        `, [splitEval.reason, billId]);
                        return;
                    }
                    DB.sqlDb.run('DELETE FROM utility_bill_splits WHERE bill_id = ?', [billId]);
                    for (const sp of splitEval.splits) {
                        DB.sqlDb.run(`
                            INSERT INTO utility_bill_splits (bill_id, contract_id, tenant_id, overlap_start, overlap_end, days_count, suggested_amount, final_amount)
                            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                        `, [billId, sp.contract_id, sp.tenant_id, sp.overlap_start, sp.overlap_end, sp.days, sp.suggested_amount, sp.final_amount]);
                    }
                    DB.sqlDb.run(`
                        UPDATE utility_bills
                        SET review_reason = ?
                        WHERE id = ?
                    `, [splitEval.reason, billId]);
                });
            },
            async remove(billId) {
                await DB.execute('DELETE FROM utility_bills WHERE id = ?', [billId]);
            }
        },

        // ====================================================================
        // مستودع الصيانة المترتبة على المستأجرين (Tenant Maintenance Repository)
        // ====================================================================
        Maintenance: {
            getAllDetailed(includeArchived = false) {
                let sql = `
                    SELECT m.*, t.first_name, t.father_name, t.last_name, t.national_id
                    FROM tenant_maintenance m
                    JOIN tenants t ON m.tenant_id = t.id
                `;
                if (!includeArchived) {
                    sql += ' WHERE m.settled_relation_id IS NULL';
                }
                sql += ' ORDER BY m.maint_date DESC, m.id DESC';
                return DB.query(sql);
            },
            getByTenant(tenantId, includeArchived = false) {
                let sql = `
                    SELECT * FROM tenant_maintenance
                    WHERE tenant_id = ?
                `;
                if (!includeArchived) {
                    sql += ' AND settled_relation_id IS NULL';
                }
                sql += ' ORDER BY maint_date ASC, id ASC';
                return DB.query(sql, [tenantId]);
            },
            getUnpaidByTenant(tenantId) {
                return DB.query(`
                    SELECT * FROM tenant_maintenance
                    WHERE tenant_id = ? AND is_paid = 0 AND settled_relation_id IS NULL
                    ORDER BY maint_date ASC, id ASC
                `, [tenantId]);
            },
            async add(data) {
                await DB.execute(`
                    INSERT INTO tenant_maintenance (tenant_id, maint_date, description, amount, is_paid, paid_date, settled_relation_id, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, NULL, ?)
                `, [
                    data.tenant_id,
                    data.maint_date,
                    data.description,
                    data.amount,
                    data.is_paid ? 1 : 0,
                    data.is_paid ? (data.paid_date || data.maint_date) : null,
                    Logic.todayISO()
                ]);
            },
            async togglePaid(id, isPaid, paidDate = null) {
                const pDate = isPaid ? (paidDate || Logic.todayISO()) : null;
                await DB.execute(
                    'UPDATE tenant_maintenance SET is_paid = ?, paid_date = ? WHERE id = ?',
                    [isPaid ? 1 : 0, pDate, id]
                );
            },
            async remove(id) {
                await DB.execute('DELETE FROM tenant_maintenance WHERE id = ?', [id]);
            }
        },

        // ====================================================================
        // مستودع كشوف حساب المستأجرين وتصفية العلاقات (Statements Repository)
        // ====================================================================
        Statements: {
            /** جلب العقارات المرتبطة بمستأجر معين */
            getPropertiesForTenant(tenantId, includeArchived = false) {
                const relFilter = includeArchived ? '' : "AND r.status = 'مفتوحة'";
                return DB.query(`
                    SELECT DISTINCT p.id, p.description
                    FROM properties p
                    WHERE p.id IN (
                        SELECT c.property_id FROM contracts c
                        JOIN relations r ON c.relation_id = r.id
                        WHERE c.tenant_id = ? ${relFilter}
                    )
                    OR p.id IN (
                        SELECT b.property_id FROM utility_bills b
                        JOIN utility_bill_splits s ON s.bill_id = b.id
                        LEFT JOIN contracts c ON s.contract_id = c.id
                        LEFT JOIN relations r ON c.relation_id = r.id
                        WHERE s.tenant_id = ? AND (r.id IS NULL OR r.status = 'مفتوحة' ${includeArchived ? "OR r.status = 'مُصفّاة'" : ''})
                    )
                    ORDER BY p.description
                `, [tenantId, tenantId]);
            },

            /** جلب العلاقات المفتوحة للمستأجر لإمكانية تصفية أي منها */
            getOpenRelationsForTenant(tenantId, propertyId = null) {
                let sql = `
                    SELECT r.*, p.description AS prop_desc,
                           (SELECT COALESCE(SUM(c.deposit), 0) FROM contracts c WHERE c.relation_id = r.id) AS total_deposit,
                           (SELECT MAX(c.end_date) FROM contracts c WHERE c.relation_id = r.id) AS last_end_date
                    FROM relations r
                    JOIN properties p ON r.property_id = p.id
                    WHERE r.tenant_id = ? AND r.status = 'مفتوحة'
                `;
                const params = [tenantId];
                if (propertyId) {
                    sql += ' AND r.property_id = ?';
                    params.push(propertyId);
                }
                sql += ' ORDER BY r.id ASC';
                return DB.query(sql, params);
            },

            /** جلب فواتير الماء والكهرباء المرحّلة للمستأجر (مع استبعاد العلاقات المُصفّاة افتراضياً) */
            getTenantUtilitySplits(tenantId, propertyId = null, onlyUnpaid = false, includeArchived = false) {
                let sql = `
                    SELECT s.*, b.bill_type, b.cycle_code, b.period_start, b.period_end, b.amount AS bill_total_amount,
                           b.created_at AS bill_created_at, b.posted_at AS bill_posted_at, b.property_id, b.status AS bill_status,
                           (SELECT COUNT(*) FROM utility_bill_splits s2 WHERE s2.bill_id = b.id) AS bill_splits_count,
                           m.meter_number, p.description AS prop_desc, r.status AS rel_status
                    FROM utility_bill_splits s
                    JOIN utility_bills b ON s.bill_id = b.id
                    JOIN meters m ON b.meter_id = m.id
                    JOIN properties p ON b.property_id = p.id
                    LEFT JOIN contracts c ON s.contract_id = c.id
                    LEFT JOIN relations r ON c.relation_id = r.id
                    WHERE s.tenant_id = ? AND b.status = 'posted'
                `;
                const params = [tenantId];
                if (!includeArchived) {
                    sql += " AND (r.id IS NULL OR r.status = 'مفتوحة')";
                }
                if (propertyId) {
                    sql += ' AND b.property_id = ?';
                    params.push(propertyId);
                }
                if (onlyUnpaid) {
                    sql += ' AND s.is_paid = 0';
                }
                sql += ' ORDER BY COALESCE(s.paid_date, b.posted_at, b.created_at) ASC, b.cycle_code ASC, s.id ASC';
                return DB.query(sql, params);
            },

            /** جلب مبالغ التأمين المستلمة في عقود المستأجر */
            getTenantDeposits(tenantId, propertyId = null, includeArchived = false) {
                let sql = `
                    SELECT c.id, c.relation_id, c.start_date, c.end_date, c.deposit, c.property_id,
                           p.description AS prop_desc, r.status AS rel_status, r.settled_at, r.refunded_deposit
                    FROM contracts c
                    JOIN properties p ON c.property_id = p.id
                    JOIN relations r ON c.relation_id = r.id
                    WHERE c.tenant_id = ? AND c.deposit > 0
                `;
                const params = [tenantId];
                if (!includeArchived) {
                    sql += " AND r.status = 'مفتوحة'";
                }
                if (propertyId) {
                    sql += ' AND c.property_id = ?';
                    params.push(propertyId);
                }
                sql += ' ORDER BY c.start_date ASC, c.id ASC';
                return DB.query(sql, params);
            },

            /** جلب قيود تصفية العلاقات وإعادة التأمين في حال عرض الأرشيف */
            getSettledRelations(tenantId, propertyId = null) {
                let sql = `
                    SELECT r.*, p.description AS prop_desc
                    FROM relations r
                    JOIN properties p ON r.property_id = p.id
                    WHERE r.tenant_id = ? AND r.status = 'مُصفّاة'
                `;
                const params = [tenantId];
                if (propertyId) {
                    sql += ' AND r.property_id = ?';
                    params.push(propertyId);
                }
                sql += ' ORDER BY r.settled_at ASC, r.id ASC';
                return DB.query(sql, params);
            },

            /**
             * تنفيذ تصفية علاقة إيجارية وإعادة التأمين للمستأجر:
             * - التحقق من عدم وجود فواتير خدمات أو أعمال صيانة غير مسددة
             * - إغلاق العلاقة (مُصفّاة) وتوثيق تاريخ التصفية ومبلغ التأمين المُعاد
             * - أرشفة أعمال الصيانة المسددة ضمن هذه العلاقة حتى لا تظهر عند عودة المستأجر مستقبلاً
             */
            async settleRelation(relationId, settleDate, refundedDeposit) {
                const rel = DB.queryOne('SELECT * FROM relations WHERE id = ?', [relationId]);
                if (!rel) throw new Error('العلاقة الإيجارية غير موجودة.');
                if (rel.status === 'مُصفّاة') throw new Error('هذه العلاقة مُصفّاة مسبقاً.');

                const unpaidBills = DB.query(`
                    SELECT s.id FROM utility_bill_splits s
                    JOIN utility_bills b ON s.bill_id = b.id
                    LEFT JOIN contracts c ON s.contract_id = c.id
                    WHERE s.tenant_id = ? AND b.property_id = ? AND b.status = 'posted' AND s.is_paid = 0
                      AND (c.relation_id = ? OR c.relation_id IS NULL)
                `, [rel.tenant_id, rel.property_id, relationId]);

                if (unpaidBills.length > 0) {
                    throw new Error(`لا يمكن تصفية الحساب لوجود (${unpaidBills.length}) فاتورة ماء أو كهرباء غير مسددة على هذا العقار.`);
                }

                const unpaidMaint = DB.Repos.Maintenance.getUnpaidByTenant(rel.tenant_id);
                if (unpaidMaint.length > 0) {
                    throw new Error(`لا يمكن تصفية الحساب لوجود (${unpaidMaint.length}) عمل صيانة غير مسدد على ذمة المستأجر.`);
                }

                await DB.transaction(() => {
                    const today = Logic.todayISO();
                    DB.sqlDb.run(`
                        UPDATE contracts
                        SET end_date = CASE WHEN end_date > ? THEN ? ELSE end_date END,
                            terminated_early = CASE WHEN end_date > ? THEN 1 ELSE terminated_early END
                        WHERE relation_id = ? AND start_date <= ?
                    `, [settleDate, settleDate, settleDate, relationId, settleDate]);

                    DB.sqlDb.run(`
                        UPDATE relations
                        SET status = 'مُصفّاة', settled_at = ?, refunded_deposit = ?
                        WHERE id = ?
                    `, [settleDate || today, refundedDeposit, relationId]);

                    // أرشفة أعمال الصيانة المسددة السابقة على المستأجر ضمن هذه التصفية
                    DB.sqlDb.run(`
                        UPDATE tenant_maintenance
                        SET settled_relation_id = ?
                        WHERE tenant_id = ? AND is_paid = 1 AND settled_relation_id IS NULL
                    `, [relationId, rel.tenant_id]);
                });
            },

            /**
             * بناء كشف الحساب الشامل والمرتب زمنياً للمستأجر
             */
            buildComprehensiveStatement(tenantId, propertyId = null, includeArchived = false) {
                const deposits = this.getTenantDeposits(tenantId, propertyId, includeArchived);
                const splits = this.getTenantUtilitySplits(tenantId, propertyId, false, includeArchived);
                const maintList = DB.Repos.Maintenance.getByTenant(tenantId, includeArchived);
                const settledRels = includeArchived ? this.getSettledRelations(tenantId, propertyId) : [];

                const entries = [];

                // 1. مبالغ التأمين المستلمة أثناء العقود وتجديدها
                for (const d of deposits) {
                    entries.push({
                        date: d.start_date,
                        category: 'deposit',
                        category_label: 'تأمين عقد',
                        description: `مبلغ تأمين مستلم عند بدء/تجديد عقد (${d.prop_desc})`,
                        debit: 0,
                        credit: d.deposit,
                        status_badge: d.rel_status === 'مُصفّاة' ? 'مقبوض (أرشيف مُصفّى)' : 'مقبوض (أمانة)',
                        action_type: null,
                        ref_id: d.id
                    });
                }

                // 2. قيود إعادة التأمين عند التصفية (تظهر في وضع الأرشيف الشامل)
                for (const sr of settledRels) {
                    if (sr.refunded_deposit > 0) {
                        entries.push({
                            date: sr.settled_at || sr.created_at,
                            category: 'deposit_refund',
                            category_label: 'إعادة تأمين وتصفية',
                            description: `إعادة مبلغ التأمين وتصفية حساب عقد (${sr.prop_desc})`,
                            debit: sr.refunded_deposit,
                            credit: 0,
                            is_paid: true,
                            status_badge: 'مُعاد ومُصفّى',
                            action_type: null,
                            ref_id: sr.id
                        });
                    }
                }

                // 3. فواتير الماء والكهرباء:
                // - التاريخ: تاريخ التسديد إن كانت مسددة، أو تاريخ إدخالها/ترحيلها في البرنامج إن كانت غير مسددة
                // - البيان: إظهار "حصة" وعدد الأيام فقط عند تحمل جزء من الفاتورة، وإخفاؤها عند تحمل كامل الفاتورة
                for (const s of splits) {
                    const isPartial = (s.bill_splits_count > 1) || (s.final_amount < s.bill_total_amount);
                    const cycleDisp = Logic.formatCycleDisplay(s.cycle_code);
                    const baseDesc = isPartial
                        ? `حصة فاتورة ${s.bill_type} - دورة (${cycleDisp}) - عداد (${s.meter_number}) [${s.prop_desc}] (${s.days_count} يوم)`
                        : `فاتورة ${s.bill_type} - دورة (${cycleDisp}) - عداد (${s.meter_number}) [${s.prop_desc}]`;

                    const entryDate = s.is_paid === 1
                        ? (s.paid_date || s.bill_posted_at || s.bill_created_at)
                        : (s.bill_posted_at || s.bill_created_at);

                    entries.push({
                        date: entryDate,
                        category: 'utility_bill',
                        category_label: `فاتورة ${s.bill_type}`,
                        description: baseDesc,
                        debit: s.final_amount,
                        credit: 0,
                        is_paid: s.is_paid === 1,
                        status_badge: s.is_paid === 1 ? 'مسددة' : 'غير مسددة',
                        action_type: s.rel_status === 'مُصفّاة' ? null : 'utility',
                        ref_id: s.id,
                        paid_date: s.paid_date
                    });

                    if (s.is_paid === 1) {
                        entries.push({
                            date: s.paid_date || entryDate,
                            category: 'utility_payment',
                            category_label: `تسديد ${s.bill_type}`,
                            description: `دفعة مستلمة لتسديد فاتورة ${s.bill_type} - دورة (${cycleDisp}) [${s.prop_desc}]`,
                            debit: 0,
                            credit: s.final_amount,
                            is_paid: true,
                            status_badge: 'دفعة مقبوضة',
                            action_type: null,
                            ref_id: s.id
                        });
                    }
                }

                // 4. أعمال الصيانة المرتبطة بالمستأجر (ذكر نوع الصيانة مباشرة دون عبارة "صيانة مترتبة على المستأجر")
                for (const m of maintList) {
                    entries.push({
                        date: m.maint_date,
                        category: 'maintenance',
                        category_label: 'أعمال صيانة',
                        description: m.description,
                        debit: m.amount,
                        credit: 0,
                        is_paid: m.is_paid === 1,
                        status_badge: m.is_paid === 1 ? 'مسددة' : 'غير مسددة',
                        action_type: m.settled_relation_id ? null : 'maint',
                        ref_id: m.id,
                        paid_date: m.paid_date
                    });

                    if (m.is_paid === 1) {
                        entries.push({
                            date: m.paid_date || m.maint_date,
                            category: 'maint_payment',
                            category_label: 'تسديد صيانة',
                            description: `دفعة مستلمة لتسديد: ${m.description}`,
                            debit: 0,
                            credit: m.amount,
                            is_paid: true,
                            status_badge: 'دفعة مقبوضة',
                            action_type: null,
                            ref_id: m.id
                        });
                    }
                }

                // ترتيب تصاعدي دقيق حسب التاريخ
                entries.sort((a, b) => a.date.localeCompare(b.date));

                const totalDeposits = deposits.reduce((acc, x) => acc + x.deposit, 0);
                const totalUtilities = splits.reduce((acc, x) => acc + x.final_amount, 0);
                const unpaidUtilities = splits.filter(x => x.is_paid === 0).reduce((acc, x) => acc + x.final_amount, 0);
                const paidUtilities = totalUtilities - unpaidUtilities;

                const totalMaint = maintList.reduce((acc, x) => acc + x.amount, 0);
                const unpaidMaint = maintList.filter(x => x.is_paid === 0).reduce((acc, x) => acc + x.amount, 0);
                const paidMaint = totalMaint - unpaidMaint;

                const totalUnpaidDue = unpaidUtilities + unpaidMaint;

                return {
                    entries,
                    summary: {
                        totalDeposits,
                        totalUtilities,
                        paidUtilities,
                        unpaidUtilities,
                        totalMaint,
                        paidMaint,
                        unpaidMaint,
                        totalUnpaidDue
                    }
                };
            }
        }
    }
};
