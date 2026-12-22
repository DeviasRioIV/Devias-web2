// Checks for src/lib/internal/alerts/milestones.ts. No test runner in this repo:
//   node scripts/test-alert-milestones.mjs
// Exits with code 1 if anything fails.
import { currentMilestone } from "../src/lib/internal/alerts/milestones.ts";

let failures = 0;
const check = (label, actual, expected) => {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "FAIL"} ${label}${ok ? "" : `\n       got ${JSON.stringify(actual)}\n  expected ${JSON.stringify(expected)}`}`);
};
const key = (days, notice) => currentMilestone(days, notice)?.key ?? null;

// --- single points, 30-day window ---
check("fuera de la ventana (31 días, aviso 30)", key(31, 30), null);
check("entra a la ventana (30 días)", key(30, 30), "window");
check("dentro de la ventana (15 días)", key(15, 30), "window");
check("8 días: todavía 'window'", key(8, 30), "window");
check("7 días", key(7, 30), "d7");
check("2 días: sigue en d7 (no se avisó d1 todavía)", key(2, 30), "d7");
check("1 día", key(1, 30), "d1");
check("vence hoy", key(0, 30), "d0");
check("1 día vencido", key(-1, 30), "overdue_w0");
check("7 días vencido: misma semana", key(-7, 30), "overdue_w0");
check("8 días vencido: semana siguiente", key(-8, 30), "overdue_w1");
check("14 días vencido", key(-14, 30), "overdue_w1");
check("15 días vencido", key(-15, 30), "overdue_w2");
check("100 días vencido", key(-100, 30), "overdue_w14");

// --- short windows: hitos que quedan fuera de la ventana se saltean ---
check("ventana de 15 días, 15 días", key(15, 15), "window");
check("ventana de 15 días, 7 días", key(7, 15), "d7");
check("ventana de 7 días, 7 días: es la entrada a la ventana", key(7, 7), "window");
check("ventana de 7 días, 3 días: no hay d7 (queda window)", key(3, 7), "window");
check("ventana de 3 días, 1 día", key(1, 3), "d1");
check("ventana de 1 día, 1 día: es la entrada a la ventana", key(1, 1), "window");
check("ventana de 0 días, 1 día antes: nada", key(1, 0), null);
check("ventana de 0 días, el día", key(0, 0), "d0");
check("ventana de 0 días, vencido", key(-3, 0), "overdue_w0");

// --- ciclo completo: un cron diario con un log, ventana de 30 días ---
function simulate(notice, missedDays = new Set()) {
  const sent = new Set(); const sends = [];
  for (let d = notice + 5; d >= -22; d--) {            // days_remaining going down
    if (missedDays.has(d)) continue;                    // the job didn't run that day
    const m = currentMilestone(d, notice);
    if (!m || sent.has(m.key)) continue;                // nothing new -> no mail
    sent.add(m.key); sends.push(`${m.key}@${d}`);
  }
  return sends;
}
check("ciclo completo, cron todos los días", simulate(30),
  ["window@30", "d7@7", "d1@1", "d0@0", "overdue_w0@-1", "overdue_w1@-8", "overdue_w2@-15", "overdue_w3@-22"]);
check("el cron no corrió el día 7: se recupera al día siguiente", simulate(30, new Set([7])),
  ["window@30", "d7@6", "d1@1", "d0@0", "overdue_w0@-1", "overdue_w1@-8", "overdue_w2@-15", "overdue_w3@-22"]);
check("no corrió del día 7 al 0: se salta lo viejo y manda el más avanzado", simulate(30, new Set([7,6,5,4,3,2,1,0])),
  ["window@30", "overdue_w0@-1", "overdue_w1@-8", "overdue_w2@-15", "overdue_w3@-22"]);
check("ventana de 7 días: 5 mails en total hasta 15 días vencido", simulate(7).slice(0, 5),
  ["window@7", "d1@1", "d0@0", "overdue_w0@-1", "overdue_w1@-8"]);
check("máximo de avisos ANTES de vencer con ventana de 30 días", simulate(30).filter((s) => Number(s.split("@")[1]) > 0).length, 3);

console.log(failures === 0 ? "\nTODO OK" : `\n${failures} FALLA(S)`);
process.exit(failures === 0 ? 0 : 1);
