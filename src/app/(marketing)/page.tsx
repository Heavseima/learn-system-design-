import type { Metadata } from "next";
import Link from "next/link";
import { SequenceDiagram } from "@/components/diagram/SequenceDiagram";
import { Quiz } from "@/components/lesson/client";
import { ButtonLink, table } from "@/components/ui";
import { caseStudies, exercises, labs, sheets } from "@/content/catalog";
import type { PathId } from "@/content/types";
import { allLessons, getLesson, lessonHref, paths, tracks, tracksIn } from "@/content/curriculum";
import { HeroDrawing } from "./HeroDrawing";
import { countWord, lessonChecklist, lessonFailures, lessonPolicies, lessonQuestion, lessonRef, lessonSequence } from "./landing-content";
import { Tabs } from "./Tabs";
import styles from "./landing.module.css";

export const metadata: Metadata = {
  title: { absolute: "Loadbearing, a free backend engineering curriculum" },
  description: "Free lessons and labs in system design, Spring Boot and DevOps for working backend engineers. No account needed.",
};

const pad = (n: number) => String(n).padStart(2, "0");

/** One line per path, so the two build paths do not repeat each other. */
const PATH_NOTE: Record<PathId, string> = {
  "system-design": "Trade-offs and failure modes",
  "spring-boot": "Services you write and run",
  devops: "Pipelines and clusters you operate",
};

export default function HomePage() {
  const sample = getLesson(lessonRef.track, lessonRef.slug);
  const minutes = allLessons.map(({ lesson }) => lesson.minutes);
  const groups = [
    { label: "Classic systems", items: caseStudies.filter((study) => study.kind === "classic") },
    { label: "LLM and agent systems", items: caseStudies.filter((study) => study.kind === "ai") },
  ];
  const register = [
    { label: "Tracks", value: tracks.length },
    { label: "Lessons", value: allLessons.length },
    { label: "Case studies", value: caseStudies.length },
    { label: "Labs", value: labs.length },
    { label: "Practice exercises", value: exercises.length },
    { label: "Reference sheets", value: sheets.length },
  ];

  return (
    <>
      <section className={styles.hero} aria-labelledby="hero-title">
        <div className={`container ${styles.heroGrid}`}>
          <div className={styles.heroText}>
            <ul className={styles.heroKicker} aria-label="Learning paths">
              {paths.map((path) => (
                <li key={path.id} data-path={path.id}>
                  {path.title}
                </li>
              ))}
            </ul>
            <h1 id="hero-title" className={styles.heroTitle}>
              The backend you get paged for
            </h1>
            <p className={`lead ${styles.heroLead}`}>Free lessons and labs in system design, Spring Boot and DevOps.</p>
            <div className={styles.actions}>
              <ButtonLink href="/learn" variant="primary" className={styles.cta}>
                Open the curriculum
              </ButtonLink>
              <ButtonLink href="/labs" className={styles.cta}>
                Try a lab
              </ButtonLink>
            </div>
          </div>
          <div className={styles.heroVisual}>
            <HeroDrawing />
          </div>
        </div>
      </section>

      {sample && (
        <section className={styles.anatomy} aria-labelledby="anatomy-title">
          <div className="container">
            <div className={styles.headSplit}>
              <h2 id="anatomy-title">One lesson, taken apart</h2>
              <p className={styles.headLine}>
                From <Link href={lessonHref(sample.track.id, sample.lesson.slug)}>{sample.lesson.title}</Link>, a <span className="num">{sample.lesson.minutes} min</span> read.
              </p>
            </div>
            <Tabs
              label="Parts of the lesson"
              className={styles.parts}
              items={[
                { id: "drawing", label: "The drawing", panel: <SequenceDiagram {...lessonSequence} /> },
                {
                  id: "table",
                  label: "Trade-off table",
                  panel: (
                    <div className={styles.partFrame}>
                      <div className={table.wrap}>
                        <table className={table.table}>
                          <thead>
                            <tr>
                              <th scope="col">Policy</th>
                              <th scope="col">How it works</th>
                              <th scope="col">Staleness</th>
                              <th scope="col">What it costs you</th>
                            </tr>
                          </thead>
                          <tbody>
                            {lessonPolicies.map((row) => (
                              <tr key={row.policy}>
                                <th scope="row">{row.policy}</th>
                                <td>{row.how}</td>
                                <td>{row.staleness}</td>
                                <td>{row.cost}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ),
                },
                {
                  id: "failures",
                  label: "Failure modes",
                  panel: (
                    <dl className={`${styles.partFrame} ${styles.failures}`}>
                      {lessonFailures.map((mode) => (
                        <div key={mode.name}>
                          <dt>{mode.name}</dt>
                          <dd>{mode.text}</dd>
                        </div>
                      ))}
                    </dl>
                  ),
                },
                {
                  id: "checklist",
                  label: "Checklist",
                  panel: (
                    <ul className={`${styles.partFrame} ${styles.checklist}`}>
                      {lessonChecklist.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  ),
                },
                {
                  id: "check",
                  label: "Self-check",
                  panel: (
                    <div className={styles.partFrame}>
                      <Quiz questions={[lessonQuestion]} />
                    </div>
                  ),
                },
              ]}
            />
          </div>
        </section>
      )}

      <section className={styles.paths} aria-labelledby="paths-title">
        <div className="container">
          <div className={styles.headSplit}>
            <h2 id="paths-title">
              {countWord(paths.length, true)} paths, {countWord(tracks.length)} tracks
            </h2>
            <p className={styles.headLine}>
              <span className="num">{allLessons.length}</span> lessons, each a <span className="num">{Math.min(...minutes)}</span> to <span className="num">{Math.max(...minutes)} min</span> read.
            </p>
          </div>
          <div className={styles.elevations}>
            {paths.map((path) => {
              const own = tracksIn(path.id);
              return (
                <div key={path.id} className={styles.elevation} data-path={path.id}>
                  <h3>{path.title}</h3>
                  <p className={styles.pathNote}>{PATH_NOTE[path.id]}</p>
                  <ol className={styles.trackList}>
                    {own.map((track) => (
                      <li key={track.id}>
                        <Link href={`/learn/${track.id}`} className={styles.track}>
                          <span className={styles.trackNo}>{track.number}</span>
                          <span className={styles.trackTitle}>{track.title}</span>
                          <span className={styles.trackCount}>{track.lessons.length}</span>
                        </Link>
                      </li>
                    ))}
                  </ol>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className={styles.labs} aria-labelledby="labs-title">
        <div className="container">
          <div className={styles.headSplit}>
            <h2 id="labs-title">{countWord(labs.length, true)} labs to break things in</h2>
            <p className={styles.headLine}>Change a setting and watch the system answer.</p>
          </div>
          <Tabs
            label="Labs"
            orientation="vertical"
            className={styles.labIndex}
            items={labs.map((lab, i) => {
              const related = allLessons.filter(({ lesson }) => lesson.labs?.includes(lab.id)).slice(0, 1);
              return {
                id: lab.id,
                label: (
                  <>
                    <span className={styles.trackNo}>{pad(i + 1)}</span>
                    {lab.title}
                  </>
                ),
                panel: (
                  <div className={styles.labPanel}>
                    <h3 className={styles.labTitle}>{lab.title}</h3>
                    <p className={styles.labSummary}>{lab.summary}</p>
                    <dl className={styles.labFacts}>
                      <div>
                        <dt>Teaches</dt>
                        <dd>{lab.teaches}</dd>
                      </div>
                      {related.length > 0 && (
                        <div>
                          <dt>Goes with</dt>
                          <dd>
                            {related.map(({ track, lesson }, n) => (
                              <span key={lesson.slug}>
                                {n > 0 && ", "}
                                <Link href={lessonHref(track.id, lesson.slug)}>{lesson.title}</Link>
                              </span>
                            ))}
                          </dd>
                        </div>
                      )}
                    </dl>
                    <ButtonLink href={`/labs/${lab.id}`} className={styles.cta}>
                      Open the lab
                    </ButtonLink>
                  </div>
                ),
              };
            })}
          />
        </div>
      </section>

      <section className={styles.cases} aria-labelledby="cases-title">
        <div className="container">
          <div className={styles.casesGrid}>
            <div className={styles.casesHead}>
              <h2 id="cases-title">{countWord(caseStudies.length, true)} systems, written as design docs</h2>
              <p className={styles.headLine}>Each one names the lessons to read first.</p>
              <ButtonLink href="/case-studies" className={styles.cta}>
                Read the case studies
              </ButtonLink>
            </div>
            <table className={styles.caseTable}>
              <thead>
                <tr>
                  <th scope="col">No.</th>
                  <th scope="col">System</th>
                  <th scope="col" className={styles.right}>
                    Reading
                  </th>
                </tr>
              </thead>
              {groups.map((group) => (
                <tbody key={group.label}>
                  <tr className={styles.caseGroup}>
                    <th scope="rowgroup" colSpan={3}>
                      {group.label}
                    </th>
                  </tr>
                  {group.items.map((study) => (
                    <tr key={study.slug}>
                      <td className={styles.trackNo}>{pad(caseStudies.indexOf(study) + 1)}</td>
                      <th scope="row">
                        <Link href={`/case-studies/${study.slug}`}>{study.title}</Link>
                      </th>
                      <td className={`num ${styles.right}`}>{study.minutes} min</td>
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>
          </div>
        </div>
      </section>

      <section className={styles.close} aria-labelledby="close-title">
        <div className={`container ${styles.closeGrid}`}>
          <div className={styles.closeText}>
            <h2 id="close-title">Free, with no account</h2>
            <p className={styles.headLine}>Progress saves in this browser. Sign in to carry it to another machine.</p>
            <div className={styles.actions}>
              <ButtonLink href="/learn" variant="primary" className={styles.cta}>
                Open the curriculum
              </ButtonLink>
              <ButtonLink href="/sign-in" className={styles.cta}>
                Sign in
              </ButtonLink>
            </div>
          </div>
          <dl className={styles.titleBlock} aria-label="What the curriculum holds">
            {register.map((cell) => (
              <div key={cell.label}>
                <dt>{cell.label}</dt>
                <dd>{cell.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
    </>
  );
}
