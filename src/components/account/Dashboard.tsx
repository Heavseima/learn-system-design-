"use client";

import Link from "next/link";
import { useState, useSyncExternalStore, type ReactNode } from "react";
import { Section } from "@/components/register";
import { Button, ButtonLink, Notice, Skeleton, table } from "@/components/ui";
import { authClient } from "@/lib/auth-client";
import { resetProgress, useProgress } from "@/lib/progress/store";
import type { ProgressState } from "@/lib/progress/types";
import { requestSync, useSyncStatus } from "@/lib/sync/engine";
import styles from "./account.module.css";
import { buildRegister, continueTarget, exercisesInProgress, hasAnything, recentQuizzes, type CellStatus } from "./dashboard-model";

const noop = () => () => {};
/** False during server render and hydration, true once the browser store can be read. */
const useHydrated = () => useSyncExternalStore(noop, () => true, () => false);

const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
const timeFormat = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });
const formatDate = (ms: number) => dateFormat.format(ms);

export function Dashboard({ accounts }: { accounts: boolean }) {
  return accounts ? <WithAccounts /> : <Body account={{ kind: "off" }} />;
}

type AccountState = { kind: "off" } | { kind: "loading" } | { kind: "signed-out" } | { kind: "signed-in"; name: string };

function WithAccounts() {
  const { data, isPending, error } = authClient.useSession();
  const account: AccountState = isPending
    ? { kind: "loading" }
    : data?.user
      ? { kind: "signed-in", name: data.user.name || data.user.email }
      : { kind: "signed-out" };
  return <Body account={account} sessionError={Boolean(error)} />;
}

function Body({ account, sessionError }: { account: AccountState; sessionError?: boolean }) {
  const hydrated = useHydrated();
  const progress = useProgress();
  const sync = useSyncStatus();

  if (!hydrated || account.kind === "loading") return <DashboardSkeleton />;

  const syncFailed = account.kind === "signed-in" && sync.phase === "error";

  return (
    <div className={styles.stack}>
      <SyncLine account={account} phase={sync.phase} lastSyncedAt={sync.lastSyncedAt} />
      {syncFailed && (
        <Notice
          kind="error"
          level={2}
          title="Could not sync with your account"
          action={
            <Button size="sm" onClick={requestSync}>
              Try again
            </Button>
          }
        >
          <p>Your progress is safe in this browser and will be sent to your account when the connection is back. It retries on its own.</p>
        </Notice>
      )}
      {sessionError && (
        <Notice kind="error" level={2} title="Could not check your sign-in">
          <p>Progress below is from this browser. Reload the page to try again.</p>
        </Notice>
      )}
      {hasAnything(progress) ? <Full progress={progress} account={account} /> : <Empty />}
    </div>
  );
}

function SyncLine({ account, phase, lastSyncedAt }: { account: AccountState; phase: string; lastSyncedAt: number | null }) {
  let text: ReactNode;
  if (account.kind === "off") text = "Progress is saved in this browser.";
  else if (account.kind === "signed-out")
    text = (
      <>
        Progress is saved in this browser only. <Link href="/sign-in">Sign in</Link> to keep it across devices.
      </>
    );
  else if (account.kind === "signed-in") {
    const when = phase === "syncing" ? "Syncing now." : lastSyncedAt ? `Synced at ${timeFormat.format(lastSyncedAt)}.` : "Waiting to sync.";
    text = `Signed in as ${account.name}. ${phase === "error" ? "Sync paused." : when}`;
  }
  return (
    <p className={styles.sync} role="status" aria-live="polite">
      {text}
    </p>
  );
}

function Empty() {
  return (
    <Notice
      kind="empty"
      level={2}
      title="Nothing started yet"
      action={
        <ButtonLink href="/learn" variant="primary">
          Browse the curriculum
        </ButtonLink>
      }
    >
      <p>Open a lesson and it shows up here: where you left off, what each track has left, your quiz scores and your exercise drafts.</p>
    </Notice>
  );
}

function Full({ progress, account }: { progress: ProgressState; account: AccountState }) {
  const next = continueTarget(progress);
  const register = buildRegister(progress);
  const quizzes = recentQuizzes(progress);
  const drafts = exercisesInProgress(progress);
  const lessonsDone = register.reduce((n, group) => n + group.done, 0);
  const lessonsTotal = register.reduce((n, group) => n + group.total, 0);

  return (
    <div>
      <Section number="01" title="Continue" summary="The last lesson or case study you opened and have not marked complete.">
        {next ? (
          <div className={styles.continue}>
            <p className={styles.continueKicker}>{next.context}</p>
            <p className={styles.continueTitle}>{next.title}</p>
            <p className={styles.continueMeta}>Opened {formatDate(next.updatedAt)}</p>
            <ButtonLink href={next.href} variant="primary">
              Continue reading
            </ButtonLink>
          </div>
        ) : (
          <Notice
            kind="empty"
            title="Nothing half-read"
            action={
              <ButtonLink href="/learn" size="sm">
                Pick the next lesson
              </ButtonLink>
            }
          >
            <p>Everything you have opened is marked complete.</p>
          </Notice>
        )}
      </Section>

      <Section number="02" title="Register" summary="Every track, one cell per lesson. Filled is complete, shaded is opened, outlined is not started." meta={`${lessonsDone} of ${lessonsTotal} complete`}>
        <div className={styles.stack}>
        <div className={table.wrap}>
          <table className={table.table}>
            <caption className="visually-hidden">Lessons completed per path and track</caption>
            <thead>
              <tr>
                <th scope="col">Track</th>
                <th scope="col">Lessons</th>
                <th scope="col" className={table.num}>
                  Done
                </th>
              </tr>
            </thead>
            {register.map((group) => (
              <tbody key={group.id}>
                <tr className={styles.groupRow}>
                  <th scope="rowgroup" colSpan={2}>
                    {group.title}
                  </th>
                  <th scope="row" className={table.num}>
                    {group.done} / {group.total}
                  </th>
                </tr>
                {group.rows.map((row) => (
                  <tr key={row.id}>
                    <td>
                      {row.number && <span className={styles.trackNo}>{row.number}</span>}
                      <Link href={row.href}>{row.title}</Link>
                    </td>
                    <td>
                      <Cells cells={row.cells} label={`${row.done} complete, ${row.started} opened, ${row.total - row.done - row.started} not started`} />
                    </td>
                    <td className={table.num}>
                      {row.done} / {row.total}
                    </td>
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
        <ul className={styles.legend} aria-hidden="true">
          <li>
            <span className={styles.cellMark} data-status="done" /> Complete
          </li>
          <li>
            <span className={styles.cellMark} data-status="started" /> Opened
          </li>
          <li>
            <span className={styles.cellMark} data-status="none" /> Not started
          </li>
        </ul>
        </div>
      </Section>

      <Section number="03" title="Quiz results" summary="Your latest self-check scores, newest first.">
        {quizzes.length > 0 ? (
          <div className={table.wrap}>
            <table className={table.table}>
              <thead>
                <tr>
                  <th scope="col">Lesson</th>
                  <th scope="col" className={table.num}>
                    Score
                  </th>
                  <th scope="col" className={table.num}>
                    Taken
                  </th>
                </tr>
              </thead>
              <tbody>
                {quizzes.map((quiz) => (
                  <tr key={quiz.id}>
                    <td>
                      <Link href={quiz.href}>{quiz.title}</Link>
                    </td>
                    <td className={table.num}>
                      {quiz.score} / {quiz.total}
                    </td>
                    <td className={table.num}>{formatDate(quiz.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Notice kind="empty" title="No quizzes taken">
            <p>Each lesson ends with a short self-check. Scores land here when you check your answers.</p>
          </Notice>
        )}
      </Section>

      <Section number="04" title="Exercises" summary="Practice answers you have drafted, with how much of the rubric you ticked.">
        {drafts.length > 0 ? (
          <div className={table.wrap}>
            <table className={table.table}>
              <thead>
                <tr>
                  <th scope="col">Exercise</th>
                  <th scope="col" className={table.num}>
                    Words
                  </th>
                  <th scope="col" className={table.num}>
                    Rubric
                  </th>
                  <th scope="col" className={table.num}>
                    Saved
                  </th>
                </tr>
              </thead>
              <tbody>
                {drafts.map((draft) => (
                  <tr key={draft.id}>
                    <td>
                      <Link href={draft.href}>{draft.title}</Link>
                    </td>
                    <td className={table.num}>{draft.words}</td>
                    <td className={table.num}>{draft.checked > 0 ? `${draft.covered} / ${draft.checked}` : "Not checked"}</td>
                    <td className={table.num}>{formatDate(draft.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Notice
            kind="empty"
            title="No exercise drafts"
            action={
              <ButtonLink href="/practice" size="sm">
                Open practice
              </ButtonLink>
            }
          >
            <p>Draft an answer to a practice exercise and it is kept here until you come back to it.</p>
          </Notice>
        )}
      </Section>

      <Section number="05" title="This browser" summary="Progress lives in this browser first. Clearing it cannot be undone here.">
        <ResetControl signedIn={account.kind === "signed-in"} />
      </Section>
    </div>
  );
}

function Cells({ cells, label }: { cells: CellStatus[]; label: string }) {
  return (
    <span className={styles.cells} role="img" aria-label={label}>
      {cells.map((status, i) => (
        <span key={i} className={styles.cellMark} data-status={status} />
      ))}
    </span>
  );
}

function ResetControl({ signedIn }: { signedIn: boolean }) {
  const [confirming, setConfirming] = useState(false);
  const consequence = signedIn
    ? "This clears lessons, quiz scores and exercise drafts saved in this browser. Your account keeps its copy, and it comes back here the next time this browser syncs."
    : "This clears lessons, quiz scores and exercise drafts saved in this browser. There is no other copy, so it cannot be recovered.";

  if (!confirming) {
    return (
      <div className={styles.reset}>
        <p className={styles.resetText}>Start again from nothing on this device.</p>
        <Button onClick={() => setConfirming(true)}>Reset local progress</Button>
      </div>
    );
  }
  return (
    <div className={styles.reset} role="group" aria-labelledby="reset-confirm">
      <p id="reset-confirm" className={styles.resetText}>
        {consequence}
      </p>
      <div className={styles.resetActions}>
        <Button
          onClick={() => {
            resetProgress();
            setConfirming(false);
          }}
        >
          Clear this browser
        </Button>
        <Button variant="quiet" onClick={() => setConfirming(false)} autoFocus>
          Keep my progress
        </Button>
      </div>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className={styles.skeletonStack} role="status" aria-busy="true" aria-label="Loading your progress">
      <Skeleton width="45%" />
      <Skeleton height="8lh" />
      <Skeleton width="30%" height="2lh" />
      <Skeleton height="16lh" />
    </div>
  );
}
