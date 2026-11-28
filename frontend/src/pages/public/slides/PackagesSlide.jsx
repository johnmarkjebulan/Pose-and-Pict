import PackagePager, { usePackagePage } from "../../../components/common/PackagePager";
import { packagePhoto } from "../../../utils/catalogMedia";
import { Link } from 'react-router-dom';
const extraMedia = [
  ['available-backdrops.jpg','Available Plain Backdrops'], ['toddler-backdrops.jpg','Toddler Monthly Milestone Backdrops'], ['add-ons.jpg','Studio Add-ons'], ['toddler-sample-gallery.jpg','Toddler Portrait Samples'],
];
const money = value => new Intl.NumberFormat('en-PH', {style:'currency',currency:'PHP',maximumFractionDigits:2}).format(Number(value));
function MediaCards({ items }) {
  return <div className="pp-media-grid">{items.map(([file,title]) => <a key={file} href={'/studio-media/'+file} target="_blank" rel="noopener noreferrer" className="pp-media-card"><img src={'/studio-media/'+file} alt={title} loading="lazy" draggable="false"/><span>{title} ↗</span></a>)}</div>;
}
export default function PackagesSlide({ packages, loading, error, reload, bookPath, onBrowse }) {
  const pagination = usePackagePage(packages);
  return <section className="pp-slide pp-packages" aria-labelledby="pp-packages-title"><div className="pp-section-inner">
    <p className="pp-eyebrow">Our photography packages</p><h2 id="pp-packages-title">Your story. Your style.</h2><p className="pp-description">Find the perfect experience for your special moments.</p>
    {loading ? <p role="status">Loading studio packages…</p> : error ? <div className="pp-status" role="status"><p>Live packages could not be loaded. Please try again.</p><button className="pp-cta pp-outline" onClick={reload}>Try again</button></div> : packages.length === 0 ? <p role="status">No active packages are available right now.</p> : <><div className="pp-package-grid">{pagination.visible.map(pkg => <article className="pp-pkg" key={pkg.id}>
      {packagePhoto(pkg) && <a href={packagePhoto(pkg)} onClick={pkg.image_data ? e => {e.preventDefault(); const w=window.open('','_blank'); if(w){w.opener=null;const img=w.document.createElement('img');img.src=pkg.image_data;img.alt=pkg.name;img.style.maxWidth='100%';w.document.body.append(img);}} : undefined} target="_blank" rel="noopener noreferrer" aria-label={'View '+pkg.name+' image'}><img src={packagePhoto(pkg)} alt={pkg.name} loading="lazy" draggable="false" /></a>}
      <div className="pp-pkg-body"><h3>{pkg.name}</h3><strong className="pp-price">{money(pkg.price)}</strong><p>{pkg.description}</p><ul><li>Up to {pkg.max_people} {Number(pkg.max_people)===1?'person':'people'}</li><li>{pkg.duration}-minute session</li>{Number(pkg.printed_photos)>0 && <li>{pkg.printed_photos} printed photos</li>}{(Array.isArray(pkg.services)?pkg.services:[]).map((s,i)=><li key={i}>{s}</li>)}</ul><Link className="pp-cta pp-outline" to={bookPath}>Book Now ↗</Link></div>
    </article>)}</div><PackagePager pagination={pagination} onBrowse={onBrowse}/></>}
    <p className="pp-description">Printed photos according to your selected package. No digital copies are provided.</p>
    <details className="pp-extra"><summary>Backdrops, add-ons & sample portraits</summary><p className="pp-description">Check with the studio for current backdrop and add-on availability.</p><MediaCards items={extraMedia}/></details>
  </div></section>;
}
