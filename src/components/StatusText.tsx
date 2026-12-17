import { AlertTriangle, CheckCircle2, Clock, Hourglass, XCircle } from 'lucide-react';

interface StatusTextProps {
  status:
    | 'Paid'
    | 'Due'
    | 'Overdue'
    | 'Expiring Soon'
    | 'Optimal'
    | 'Low Stock'
    | 'Out of Stock'
    | 'Pending'
    | 'Connected'
    | 'Needs Verification'
    | 'Success'
    | 'Warning'
    | 'Error';
}

export function StatusText({ status }: StatusTextProps) {
  switch (status) {
    case 'Paid':
    case 'Optimal':
    case 'Connected':
    case 'Success':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400 whitespace-nowrap">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{status}</span>
        </span>
      );
    case 'Expiring Soon':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-400 whitespace-nowrap">
          <Hourglass className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{status}</span>
        </span>
      );
    case 'Due':
    case 'Low Stock':
    case 'Pending':
    case 'Needs Verification':
    case 'Warning':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-400 whitespace-nowrap">
          <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{status}</span>
        </span>
      );
    case 'Overdue':
    case 'Out of Stock':
    case 'Error':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-400 whitespace-nowrap">
          {status === 'Out of Stock' || status === 'Error' ? (
            <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          )}
          <span>{status}</span>
        </span>
      );
  }
}
