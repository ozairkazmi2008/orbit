import React from 'react';
import { Flag, X } from 'lucide-react';
import { submitReport } from '../lib/orbitApi';
import { VALIDATION_LIMITS } from '../lib/validation';
import type { UserPublic } from '../types/orbit';
import { PostComposer } from './PostComposer';

interface ReportModalProps {
  reporterId: string;
  target: {
    type: 'post' | 'user' | 'community' | 'message';
    id: string;
    label: string;
  } | null;
  onClose: () => void;
}

const REPORT_REASONS = [
  'Spam or misleading content',
  'Harassment or bullying',
  'Hate speech or abusive language',
  'Impersonation',
  'Inappropriate or unsafe media',
  'Other',
];

export function ReportModal({ reporterId, target, onClose }: ReportModalProps) {
  const [reason, setReason] = React.useState(REPORT_REASONS[0]);
  const [details, setDetails] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [submitted, setSubmitted] = React.useState(false);

  if (!target) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await submitReport({
        reporterId,
        targetType: target.type,
        targetId: target.id,
        reason,
        details,
      });
      setSubmitted(true);
      setTimeout(() => {
        setSubmitted(false);
        setDetails('');
        onClose();
      }, 1200);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#1B1718]/50 flex items-center justify-center p-4">
      <div className="bg-white border border-[#EDE1E3] rounded-2xl max-w-md w-full p-6 shadow-xl">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Flag className="w-4 h-4 text-[#D85465]" />
            <h2 className="font-display text-lg font-bold text-[#1B1718]">Report {target.type}</h2>
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="p-1.5 rounded-xl text-[#6E6265] hover:text-[#1B1718] hover:bg-[#FDF5F6]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {submitted ? (
          <p className="py-6 text-center text-sm font-medium text-[#C44556]">
            Thank you. Your report has been recorded.
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <p className="text-xs text-[#6E6265]">
              Reporting: <span className="font-medium text-[#1B1718]">{target.label}</span>
            </p>
            <div>
              <label className="block text-xs font-medium text-[#1B1718] mb-1.5">Reason</label>
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#EDE1E3] text-sm text-[#1B1718] bg-white"
              >
                {REPORT_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1B1718] mb-1.5">
                Additional context (optional)
              </label>
              <textarea
                rows={3}
                maxLength={VALIDATION_LIMITS.REPORT_DETAILS_MAX}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Describe what happened..."
                className="w-full px-3 py-2 rounded-xl border border-[#EDE1E3] bg-[#FFFDFB] text-sm text-[#1B1718] resize-none focus:bg-white focus:border-[#D85465] focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-[#EDE1E3] text-xs font-medium text-[#6E6265] hover:bg-[#FDF5F6]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-xl bg-[#D85465] hover:bg-[#C24253] text-white text-xs font-medium"
              >
                {submitting ? 'Submitting...' : 'Submit report'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

interface CreatePostModalProps {
  open: boolean;
  currentUser: UserPublic;
  onClose: () => void;
}

export function CreatePostModal({ open, currentUser, onClose }: CreatePostModalProps) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 bg-[#1B1718]/50 flex items-center justify-center p-4">
      <div className="bg-white border border-[#EDE1E3] rounded-2xl max-w-xl w-full p-5 shadow-xl">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-display text-lg font-bold text-[#1B1718]">Create Post</h2>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="p-1.5 rounded-xl text-[#6E6265] hover:text-[#1B1718] hover:bg-[#FDF5F6]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <PostComposer currentUser={currentUser} onPostCreated={onClose} />
      </div>
    </div>
  );
}
