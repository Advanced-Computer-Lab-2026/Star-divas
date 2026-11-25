"use client";

import { useEffect, useMemo, useState } from "react";
import Alert from "@/components/ui/alert";
import CreateSomethingButton from "@/components/ui/createSomethingButton";
import EmptyState from "@/components/ui/emptyState";
import DropDown from "@/components/ui/dropDown";
import PageHeader from "@/components/shared/pageHeader";
import PageShell from "@/components/shared/pageShell";
import SectionHeading from "@/components/shared/sectionHeading";
import StatusBadge from "@/components/ui/statusBadge";
import SecondaryButton from "@/components/ui/secondaryButton";
import SearchField from "@/components/ui/searchField";
import FilterMenu from "@/components/ui/filterMenu";
import { humanizeLabel } from "@/utils/format.utils";
import CourseCatalogueDialog from "@/components/admin/courseCatalogueDialog";
import CourseDetailsDialog from "@/components/admin/courseDetailsDialog";
import CourseDeleteDialog from "@/components/admin/courseDeleteDialog";
import CourseCsvImport from "@/components/admin/courseCsvImport";
import type { CourseCatalogueItem } from "@/types/course.types";

interface ApiResponse<T> {
  data?: T;
  error?: string;
}

function redirectIfUnauthenticated(status: number): boolean {
  if (status !== 401) return false;
  window.location.replace("/api/auth/logout");
  return true;
}

const SEMESTER_FILTER_OPTIONS = [
  { label: "Any semester", value: "any" },
  ...Array.from({ length: 10 }, (_, index) => ({
    label: `Semester ${index + 1}`,
    value: String(index + 1),
  })),
];

export default function CourseCataloguePage() {
  const [courses, setCourses] = useState<CourseCatalogueItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [search, setSearch] = useState("");
  const [semester, setSemester] = useState("any");
  const [selectedCourse, setSelectedCourse] =
    useState<CourseCatalogueItem | null>(null);
  const [dialogCourse, setDialogCourse] = useState<CourseCatalogueItem | "create" | null>(
    null
  );
  const [courseToDelete, setCourseToDelete] =
    useState<CourseCatalogueItem | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function loadCourses() {
      try {
        const response = await fetch("/api/courses", {
          cache: "no-store",
          credentials: "same-origin",
        });
        if (redirectIfUnauthenticated(response.status)) return;
        const result: ApiResponse<CourseCatalogueItem[]> | null = await response
          .json()
          .catch(() => null);
        if (!response.ok) {
          throw new Error(result?.error ?? "Unable to load the course catalogue");
        }
        if (!Array.isArray(result?.data)) {
          throw new Error("The server returned an invalid course catalogue");
        }
        if (!cancelled) setCourses(result.data);
      } catch (error) {
        if (!cancelled) {
          setLoadError(
            error instanceof Error
              ? error.message
              : "Unable to load the course catalogue"
          );
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    void loadCourses();
    return () => {
      cancelled = true;
    };
  }, [reloadToken]);

  function handleRetry() {
    setLoadError("");
    setIsLoading(true);
    setReloadToken((token) => token + 1);
  }

  const visibleCourses = useMemo(() => {
    const query = search.trim().toLowerCase();
    const selectedSemester = semester === "any" ? null : Number(semester);

    return courses
      .filter((course) => {
        const matchesSearch =
          !query ||
          [
            course.code,
            course.title,
            course.courseType,
            course.faculty,
            ...course.placements.map((placement) => placement.major),
          ].some((value) => value.toLowerCase().includes(query));
        const matchesSemester =
          selectedSemester === null ||
          course.placements.some((placement) => {
            const placementEnd = placement.semesterEnd ?? placement.semester;
            return (
              placement.semester <= selectedSemester &&
              placementEnd >= selectedSemester
            );
          });
        return matchesSearch && matchesSemester;
      })
      .sort((left, right) => {
        const leftSemester = Math.min(
          ...left.placements.map(({ semester }) => semester)
        );
        const rightSemester = Math.min(
          ...right.placements.map(({ semester }) => semester)
        );
        return (
          leftSemester - rightSemester ||
          left.code.localeCompare(right.code)
        );
      });
  }, [courses, search, semester]);

  function saveCourse(course: CourseCatalogueItem, mode: "create" | "edit") {
    setCourses((current) => {
      const previousCode = current.find((item) => item.id === course.id)?.code;
      const updated =
        mode === "create"
          ? [...current, course]
          : current.map((item) =>
              item.id === course.id
                ? course
                : previousCode && previousCode !== course.code
                  ? {
                      ...item,
                      prerequisites: item.prerequisites.map((code) =>
                        code === previousCode ? course.code : code
                      ),
                    }
                  : item
            );
      return updated.sort((left, right) => left.code.localeCompare(right.code));
    });
    setSuccessMessage(
      `${course.code} was ${mode === "create" ? "created" : "updated"} in the course catalogue.`
    );
    setDialogCourse(null);
    setSelectedCourse(course);
    if (mode === "create") {
      setSearch("");
      setSemester("any");
    }
  }

  function deleteCourse(course: CourseCatalogueItem) {
    setCourses((current) => current.filter((item) => item.id !== course.id));
    setSuccessMessage(`${course.code} was deleted from the course catalogue.`);
    setSelectedCourse(null);
    setCourseToDelete(null);
  }

  return (
    <PageShell>
      <div className="space-y-section">
        <PageHeader
          kicker="Administrator"
          title="Course catalogue"
          description="Manage core, elective, and humanities courses in one catalogue. Course-code edits update linked academic and scheduling history."
          actions={
            <CreateSomethingButton
              label="Create course"
              onClick={() => {
                setSuccessMessage("");
                setDialogCourse("create");
              }}
            />
          }
        />

        {successMessage ? <Alert tone="success">{successMessage}</Alert> : null}

        <section aria-labelledby="catalogue-import-heading" className="space-y-4 rounded-md border border-hairline bg-surface-soft p-4">
          <SectionHeading id="catalogue-import-heading" title="Import course records" />
          <CourseCsvImport onImported={result => {
            setCourses(result.courses);
            setSuccessMessage(`${result.importedCount} course record${result.importedCount === 1 ? "" : "s"} imported without duplicates.`);
            setSelectedCourse(null);
          }} />
        </section>

        <section aria-labelledby="catalogue-list-heading" className="space-y-4">
          <SectionHeading
            id="catalogue-list-heading"
            title="Course list"
            count={visibleCourses.length}
            description="Select a course to see its full details and available actions."
          />

          <div className="rounded-md border border-hairline bg-surface-soft p-4">
            <SearchField
              label="Search courses"
              name="courseSearch"
              placeholder="Search by code, name, type, faculty, or major"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              action={<FilterMenu columns={1} activeCount={semester !== "any" ? 1 : 0} onClear={() => setSemester("any")}>
                <DropDown
                  label="Recommended semester"
                  value={semester}
                  options={SEMESTER_FILTER_OPTIONS}
                  onChange={(event) => setSemester(event.target.value)}
                  helperText="Shows courses recommended for that semester. Recommendations do not restrict eligibility."
                />
              </FilterMenu>}
            />
          </div>

          {loadError ? (
            <Alert tone="error" title="Unable to load course catalogue">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <span>{loadError}</span>
                <SecondaryButton size="sm" onClick={handleRetry}>
                  Retry
                </SecondaryButton>
              </div>
            </Alert>
          ) : isLoading ? (
            <Alert tone="neutral">Loading course catalogue…</Alert>
          ) : visibleCourses.length === 0 ? (
            courses.length === 0 ? (
              <EmptyState title="No courses in the catalogue">
                Create a course to start building the catalogue.
              </EmptyState>
            ) : (
              <EmptyState title="No matching courses">
                Try another search or semester.
              </EmptyState>
            )
          ) : (
            <div className="overflow-x-auto rounded-md border border-hairline">
              <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                <caption className="sr-only">Course catalogue results</caption>
                <thead className="bg-surface-soft text-muted">
                  <tr>
                    {["Course", "Type", "Recommended majors", "Credit hours"].map(
                      (heading) => (
                        <th
                          scope="col"
                          key={heading}
                          className="whitespace-nowrap px-4 py-3 font-medium"
                        >
                          {heading}
                        </th>
                      )
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {visibleCourses.map((course) => {
                    const majors = Array.from(
                      new Set(course.placements.map(({ major }) => major))
                    );
                    return (
                      <tr
                        key={course.id}
                        tabIndex={0}
                        aria-label={`View details for ${course.code}, ${course.title}`}
                        onClick={() => setSelectedCourse(course)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            setSelectedCourse(course);
                          }
                        }}
                        className="course-catalogue-row cursor-pointer focus-visible:outline-none"
                      >
                        <td className="px-4 py-3">
                          <span className="block font-medium text-ink">
                            {course.code}
                          </span>
                          <span className="mt-1 block text-sm text-body">
                            {course.title}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge>
                            {humanizeLabel(course.courseType)}
                          </StatusBadge>
                        </td>
                        <td className="px-4 py-3 text-body">
                          {majors.length > 0 ? majors.join(", ") : "—"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-body">
                          {course.creditHours ?? "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {dialogCourse ? (
        <CourseCatalogueDialog
          key={dialogCourse === "create" ? "create-course" : dialogCourse.id}
          course={dialogCourse === "create" ? null : dialogCourse}
          courses={courses}
          onClose={() => setDialogCourse(null)}
          onSaved={saveCourse}
        />
      ) : null}

      {selectedCourse ? (
        <CourseDetailsDialog
          key={selectedCourse.id}
          course={selectedCourse}
          onClose={() => setSelectedCourse(null)}
          onEdit={(course) => {
            setSelectedCourse(null);
            setDialogCourse(course);
          }}
          onDelete={(course) => {
            setSelectedCourse(null);
            setCourseToDelete(course);
          }}
        />
      ) : null}

      {courseToDelete ? (
        <CourseDeleteDialog
          key={courseToDelete.id}
          course={courseToDelete}
          onClose={() => setCourseToDelete(null)}
          onDeleted={deleteCourse}
        />
      ) : null}
    </PageShell>
  );
}
