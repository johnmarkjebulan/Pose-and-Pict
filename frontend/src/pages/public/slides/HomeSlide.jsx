import { Link } from 'react-router-dom';

export default function HomeSlide({ go, bookPath }) {
  return <section className="pp-slide pp-home" aria-labelledby="pp-home-title">
    <img className="pp-cover pp-hero-image" src="/studio-media/hero-main.jpg" alt="" draggable="false" fetchPriority="high" />
    <div className="pp-shade" />
    <div className="pp-hero-copy">
      <p className="pp-eyebrow">Your moments. Your story.</p>
      <h1 id="pp-home-title">Every moment<br />deserves a frame.</h1>
      <p className="pp-description">A photography experience made for you.</p>
      <div className="pp-actions"><Link to={bookPath} className="pp-cta">Book a Session <span aria-hidden="true">↗</span></Link><button type="button" className="pp-cta pp-outline" onClick={() => go('packages')}>Explore Our Packages <span aria-hidden="true">↗</span></button></div>
    </div>
  </section>;
}
