import PersonAvatar from "./PersonAvatar";
import { feedbackTime, feedbackReplyTime } from "../../utils/date";

const categories = [["Booking", "booking_experience"], ["Staff", "staff_service"], ["Studio", "studio_experience"], ["Cleanliness", "cleanliness"]];
const score = value => Math.max(0, Math.min(5, Math.floor(Number(value) || 0)));

export default function FeedbackCard({ feedback, currentUser, children }) {
  const f = feedback;
  const name = f.client?.name || currentUser?.name || "Client";
  const id = f.client?.id || f.client_id || currentUser?.id;
  const rating = score(f.rating);
  const author = f.reply_author;
  const identifiedAuthor = author?.id && author.id === f.replied_by && ["admin", "staff"].includes(author.role);
  const authorRole = author?.role === "admin" ? "Administrator" : "Staff";
  return (
    <article className="pp-feedback-card pose-feedback-panel p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <PersonAvatar id={id} size={48} />
          <div className="min-w-0">
            <p className="font-semibold break-words">{name}</p>
            <p className="pp-feedback-meta text-xs mt-1 break-words">{f.appointment?.tracking_number || "General Studio Feedback"}</p>
            <p className="pp-feedback-meta text-xs mt-1">{feedbackTime(f)}</p>
          </div>
        </div>
        <span className="pp-feedback-stars shrink-0" aria-label={`${rating} out of 5 stars`}>
          <span aria-hidden="true">{"★".repeat(rating)}<span className="pp-feedback-unrated">{"★".repeat(5 - rating)}</span></span>
        </span>
      </div>
      {f.comment && <p className="text-sm mt-4 whitespace-pre-line break-words">{f.comment}</p>}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mt-4 text-xs">
        {categories.map(([label, key]) => <div key={key} className="pp-feedback-rating rounded-lg p-2 flex items-center justify-between gap-1"><span>{label}</span><span className="pp-feedback-stars">{score(f[key]) ? `${score(f[key])}★` : "—"}</span></div>)}
      </div>
      {f.staff_reply ? (
        <div className="pp-feedback-reply mt-4 rounded-xl p-4">
          <div className="flex items-center gap-2">
            {identifiedAuthor ? <PersonAvatar id={author.id} replyFeedbackId={f.id} size={40} /> : <span className="pp-feedback-studio-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M4 7h4l2-3h4l2 3h4a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z"/><circle cx="12" cy="13" r="4"/></svg></span>}
            <div className="min-w-0">
              <p className="text-sm font-semibold break-words">{identifiedAuthor ? author.name : "Pose & Pics Studio"}</p>
              <p className="pp-feedback-meta text-xs">{identifiedAuthor ? `${authorRole} · Studio Reply` : "Studio Reply"}</p>
              <p className="pp-feedback-meta text-xs mt-1">{feedbackReplyTime(f)}</p>
            </div>
          </div>
          <p className="text-sm mt-3 whitespace-pre-line break-words">{f.staff_reply}</p>
        </div>
      ) : children}
    </article>
  );
}
