import SectionHeading from "@/components/shared/sectionHeading";
import type { ApprovedExtraHours } from "@/types/studentExtraHours.types";
import { formatCairoDateTime, humanizeLabel } from "@/utils/format.utils";
import { formatWalletAmount } from "@/utils/wallet.utils";
import ExtraHoursPaymentChoiceForm from "./extraHoursPaymentChoice";
import Alert from "@/components/ui/alert";
import ExtraHoursInstallment from "./extraHoursInstallment";
import ExtraHoursRetry from "./extraHoursRetry";
import ExtraHoursReceiptView from "./extraHoursReceipt";

export default function ApprovedExtraHoursCard({ request }: { request: ApprovedExtraHours }) {
  return <article className="min-w-0 space-y-4 rounded-md border border-hairline bg-canvas p-6">
    <SectionHeading level="h3" title={`${request.season ?? "Academic term"} ${request.academicYear}`} />
    {request.paymentReconciliationRequired && <Alert tone="error">An additional gateway confirmation needs university review. Do not make another payment. Contact university administration with this request reference.</Alert>}
    {request.settlementStatus === "paid" && <Alert tone="success">Payment complete. Your approved extra-hours courses and credit hours are active.</Alert>}
    <dl className="grid gap-4 text-sm sm:grid-cols-2">
      <div><dt className="text-muted">Coordinator decision</dt><dd className="text-ink">Approved{request.resolvedAt ? ` · ${formatCairoDateTime(request.resolvedAt)}` : " · Date not recorded"}</dd></div>
      <div><dt className="text-muted">Settlement status</dt><dd className="text-ink">{humanizeLabel(request.settlementStatus)}</dd></div>
      <div><dt className="text-muted">Submitted</dt><dd>{formatCairoDateTime(request.submittedAt)}</dd></div>
      <div><dt className="text-muted">Request reference</dt><dd className="break-all">{request.id}</dd></div>
    </dl>
    {request.coordinatorNote && <p className="whitespace-pre-wrap break-words text-sm text-body">Coordinator note: {request.coordinatorNote}</p>}
    <ul aria-label="Approved courses" className="divide-y divide-hairline">
      {request.courses.map(course => <li key={course.code} className="space-y-2 py-4 text-sm text-body">
        <p className="font-medium text-ink">{course.code} · {course.isRepeat ? "Repeated course" : "New course"}</p>
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          <div><dt className="text-muted">Credit hours</dt><dd>{course.creditHours}</dd></div>
          <div><dt className="text-muted">Price per hour</dt><dd>{formatWalletAmount(course.pricePerHour)}</dd></div>
          <div><dt className="text-muted">Subtotal</dt><dd>{formatWalletAmount(course.subtotal)}</dd></div>
        </dl>
      </li>)}
    </ul>
    <div className="flex flex-wrap justify-between gap-4 border-t border-hairline pt-4 text-sm text-ink">
      <p>Total approved hours: {request.requestedHours}</p><p>Total cost: {formatWalletAmount(request.totalCost)}</p>
    </div>
    <ExtraHoursPaymentChoiceForm key={`${request.id}:${request.paymentChoiceVersion}`} request={request} />
    <ExtraHoursRetry key={`retry:${request.id}:${request.paymentChoiceVersion}`} request={request} />
    {request.settlementStatus === "deferredToNextInstallment" && <ExtraHoursInstallment request={request} />}
    <ExtraHoursReceiptView request={request} />
  </article>;
}
