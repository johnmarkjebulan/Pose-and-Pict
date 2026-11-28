import { Link } from 'react-router-dom';

const steps = [
  ['Create an account or log in', 'Register using your details, then log in to your client account.'],
  ['Choose your package', 'Open Book a Session and select the photography package that fits your style.'],
  ['Reserve your date', 'Choose an available date and time from the booking calendar.'],
  ['Enter session details', 'Set the number of people, add special requests, and choose optional add-ons.'],
  ['Review and submit', 'Check your package, schedule, total and payment details before submitting.'],
  ['Submit payment proof', 'Pay the full booking total using the official studio QR or payment details, then upload your receipt.'],
  ['Track your confirmation', 'Open My Bookings to track your booking and payment verification. Your check-in QR appears once confirmed.'],
  ['Attend your photo session', 'Arrive at your scheduled time, present your booking QR, and enjoy your session. Printed photos are provided according to your package.'],
];
export default function HowItWorksSlide({ bookPath }) {
  return <section className="pp-slide pp-steps" aria-labelledby="pp-guide-title">
    <div className="pp-section-inner">
      <p className="pp-eyebrow">The studio experience</p>
      <h2 id="pp-guide-title">Make every moment count.</h2>
      <p className="pp-description">Your step-by-step guide to booking your session.</p>
      <ol className="pp-stepgrid">{steps.map(([title, desc], i) => <li key={title} className="pp-step"><strong aria-hidden="true">{String(i+1).padStart(2,'0')}</strong><div><h3>{title}</h3><p>{desc}</p></div></li>)}</ol>
      <Link to={bookPath} className="pp-cta">Start Your Booking ↗</Link>
    </div>
  </section>;
}
