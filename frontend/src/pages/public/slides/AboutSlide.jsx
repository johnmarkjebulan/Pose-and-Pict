import { Link } from 'react-router-dom';
export default function AboutSlide({bookPath}) {
  return <section className="pp-slide pp-about" aria-labelledby="pp-about-title">
    <div className="pp-about-photo"><img className="pp-cover" src="/studio-media/about-studio-portrait.jpg" alt="Pose & Pics graduation studio portrait" draggable="false"/></div>
    <div className="pp-about-copy"><p className="pp-eyebrow">Behind the lens</p><h2 id="pp-about-title">More than just<br/>a photograph.</h2><p className="pp-description">A creative space to express yourself, celebrate life's milestones, and capture memories that stay with you.</p><Link className="pp-cta pp-outline" to={bookPath}>Make it your moment ↗</Link></div>
  </section>;
}
