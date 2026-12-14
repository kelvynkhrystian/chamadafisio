const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const fsp = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const ts = require("typescript");

function compileLibsToTempDir(tempDir, relFiles) {
  const nmTarget = path.join(process.cwd(), "node_modules");
  const nmLink = path.join(tempDir, "node_modules");
  if (!fs.existsSync(nmLink)) {
    fs.symlinkSync(nmTarget, nmLink, process.platform === "win32" ? "junction" : "dir");
  }

  for (const relPath of relFiles) {
    const absIn = path.join(process.cwd(), relPath);
    let source = fs.readFileSync(absIn, "utf8");
    // Reescreve alias @/lib/ para relativo ./
    source = source.replace(/from\s+["']@\/lib\/([^"']+)["']/g, 'from "./$1"');
    const transpiled = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
        resolveJsonModule: true,
      },
      fileName: absIn,
    });
    const outPath = path.join(tempDir, relPath.replace(/\.ts$/, ".js"));
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, transpiled.outputText, "utf8");
  }
}

test("Backup Automático (Diário/Semanal/Mensal), Retenção Máxima e Melhoria na Lista", async (t) => {
  await t.test("1. Schema Prisma e migração incluem campos de agendamento e retenção", () => {
    const schema = fs.readFileSync(path.resolve(process.cwd(), "prisma/schema.prisma"), "utf-8");
    assert.match(schema, /autoBackupEnabled\s+Boolean\s+@default\(false\)/);
    assert.match(schema, /autoBackupFrequency\s+String\s+@default\("WEEKLY"\)/);
    assert.match(schema, /maxBackupsRetained\s+Int\s+@default\(10\)/);
    assert.match(schema, /autoBackupLastRunAt\s+DateTime\?/);

    const migration = fs.readFileSync(
      path.resolve(
        process.cwd(),
        "prisma/migrations/20261201133500_add_auto_backup_schedule_and_retention/migration.sql"
      ),
      "utf-8"
    );
    assert.match(migration, /ADD COLUMN `autoBackupEnabled`/);
    assert.match(migration, /ADD COLUMN `autoBackupFrequency`/);
    assert.match(migration, /ADD COLUMN `maxBackupsRetained`/);
    assert.match(migration, /ADD COLUMN `autoBackupLastRunAt`/);
  });

  await t.test("2. Rotas de API e Agendador registram autorização, Zod e rotação", () => {
    const settingsRoute = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/api/admin/backup/settings/route.ts"),
      "utf-8"
    );
    assert.match(settingsRoute, /requireAdmin\(\)/);
    assert.match(settingsRoute, /z\.enum\(\["DAILY", "WEEKLY", "MONTHLY"\]\)/);
    assert.match(settingsRoute, /maxBackupsRetained/);
    assert.match(settingsRoute, /enforceBackupRetentionPolicy/);

    const cronRoute = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/api/cron/backup/route.ts"),
      "utf-8"
    );
    assert.match(cronRoute, /runScheduledBackupIfDue/);
    assert.match(cronRoute, /CRON_SECRET/);

    const instrumentation = fs.readFileSync(
      path.resolve(process.cwd(), "src/instrumentation.ts"),
      "utf-8"
    );
    assert.match(instrumentation, /startAutoBackupScheduler/);
  });

  await t.test("3. UI de Backup possui opções Diário/Semanal/Mensal, limite máximo e novo resumo limpo", () => {
    const pageCode = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/admin/arquivos/page.tsx"),
      "utf-8"
    );

    assert.match(pageCode, /label:\s*"Diário"/);
    assert.match(pageCode, /label:\s*"Semanal"/);
    assert.match(pageCode, /label:\s*"Mensal"/);
    assert.match(pageCode, /Quantidade Máxima de Backups Guardados/);
    assert.match(pageCode, /maxBackupsRetained/);
    assert.match(pageCode, /\/api\/admin\/backup\/settings/);

    assert.match(pageCode, /appointmentCount[\s\S]*?agendamento\(s\)/);
    assert.match(pageCode, /recordCount[\s\S]*?prontuário\(s\)/);
    assert.match(pageCode, /Integridade verificada/);
    assert.doesNotMatch(
      pageCode,
      /SHA-256:\s*\{b\.checksumSha256\.slice\(/,
      "Não deve exibir o texto técnico bruto 'SHA-256: da396181...' na lista do histórico"
    );
  });

  await t.test("4. Política de retenção e cálculo de próximo backup funcionam corretamente", async () => {
    const compileDir = await fsp.mkdtemp(path.join(os.tmpdir(), "psi-backup-compile-"));
    const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), "psi-backup-ret-"));
    try {
      compileLibsToTempDir(compileDir, [
        "src/lib/db-encryption.ts",
        "src/lib/prisma.ts",
        "src/lib/translations.ts",
        "src/lib/site-media-cleanup.ts",
        "src/lib/backup.ts",
        "src/lib/auto-backup.ts",
      ]);

      const { enforceBackupRetentionPolicy } = require(path.join(compileDir, "src/lib/backup.js"));
      const {
        normalizeAutoBackupFrequency,
        normalizeMaxBackupsRetained,
        computeNextAutoBackupAt,
      } = require(path.join(compileDir, "src/lib/auto-backup.js"));

      assert.equal(normalizeAutoBackupFrequency("DAILY"), "DAILY");
      assert.equal(normalizeAutoBackupFrequency("monthly"), "MONTHLY");
      assert.equal(normalizeAutoBackupFrequency("invalid"), "WEEKLY");
      assert.equal(normalizeMaxBackupsRetained(0), 1);
      assert.equal(normalizeMaxBackupsRetained(150), 100);
      assert.equal(normalizeMaxBackupsRetained(7), 7);

      const base = new Date("2026-12-01T12:00:00.000Z");
      assert.equal(computeNextAutoBackupAt(false, "DAILY", base), null);
      assert.equal(
        computeNextAutoBackupAt(true, "DAILY", base),
        "2026-12-02T12:00:00.000Z"
      );
      assert.equal(
        computeNextAutoBackupAt(true, "WEEKLY", base),
        "2026-12-08T12:00:00.000Z"
      );
      assert.equal(
        computeNextAutoBackupAt(true, "MONTHLY", base),
        "2026-12-31T12:00:00.000Z"
      );

      const files = [
        "psi_backup_2026-12-01_10-00-00_aaa.zip",
        "psi_backup_2026-11-30_10-00-00_bbb.zip",
        "psi_backup_2026-11-29_10-00-00_ccc.zip",
        "psi_backup_2026-11-28_10-00-00_ddd.zip",
        "psi_backup_2026-11-27_10-00-00_eee.zip",
      ];
      for (const f of files) {
        await fsp.writeFile(path.join(tmpDir, f), "zip-placeholder");
      }

      let jobs = files.map((filename, idx) => ({
        id: `job_${idx + 1}`,
        filename,
        status: "COMPLETED",
        createdAt: new Date(Date.now() - idx * 86400000),
      }));

      const auditLogs = [];
      const mockDb = {
        systemSettings: {
          findUnique: async () => ({ maxBackupsRetained: 3 }),
        },
        backupJob: {
          findMany: async () => [...jobs].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
          delete: async ({ where }) => {
            jobs = jobs.filter((j) => j.id !== where.id);
            return { id: where.id };
          },
        },
        auditLog: {
          create: async ({ data }) => {
            auditLogs.push(data);
            return data;
          },
        },
      };

      const res = await enforceBackupRetentionPolicy({
        db: mockDb,
        roots: {
          backupDir: tmpDir,
          privateUploadsDir: tmpDir,
          minisiteDir: tmpDir,
          publicUploadsDir: tmpDir,
          lockFilePath: path.join(tmpDir, ".lock"),
        },
        maxBackupsRetained: 3,
      });

      assert.equal(res.maxRetained, 3);
      assert.equal(res.removedCount, 2);
      assert.deepEqual(res.removedFilenames, [
        "psi_backup_2026-11-28_10-00-00_ddd.zip",
        "psi_backup_2026-11-27_10-00-00_eee.zip",
      ]);
      assert.equal(jobs.length, 3);
      assert.equal(auditLogs.length, 1);
      assert.equal(auditLogs[0].action, "BACKUP_RETENTION_PRUNED");

      const remainingOnDisk = await fsp.readdir(tmpDir);
      assert.equal(remainingOnDisk.length, 3);
      assert.ok(remainingOnDisk.includes("psi_backup_2026-12-01_10-00-00_aaa.zip"));
      assert.ok(!remainingOnDisk.includes("psi_backup_2026-11-27_10-00-00_eee.zip"));
    } finally {
      await fsp.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
      await fsp.rm(compileDir, { recursive: true, force: true }).catch(() => {});
    }
  });

  await t.test("5. Backup completo preserva credenciais de integrações e inclui módulo de Formulários", () => {
    const backupCode = fs.readFileSync(
      path.resolve(process.cwd(), "src/lib/backup.ts"),
      "utf-8"
    );
    const uiCode = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/admin/arquivos/page.tsx"),
      "utf-8"
    );

    assert.ok(uiCode.includes("Segurança, Integridade e Backup Completo de Integrações"));
    assert.ok(backupCode.includes('"formTemplates"'));
    assert.ok(backupCode.includes('"formQuestions"'));
    assert.ok(backupCode.includes('"patientFormAssignments"'));
    assert.ok(backupCode.includes('"supportMonitoringConfigs"'));
    assert.doesNotMatch(backupCode, /configDataEncrypted:\s*null/);
    assert.doesNotMatch(backupCode, /smtpPass:\s*null/);
  });
});
