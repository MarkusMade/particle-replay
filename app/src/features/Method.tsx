import { useRef, useState } from 'react';
import { RecordLink } from './RecordLink';

export function Method() {
  const notices = document.querySelector<HTMLMetaElement>('meta[name="notices"]')?.content;
  const requested = useRef<Element | null>(null);
  const [allOpen, setAllOpen] = useState(false);
  return <article className="method"
    onClick={event => {
      requested.current = event.target instanceof Element ? event.target.closest('summary')?.parentElement ?? null : null;
    }}
    onToggle={event => {
      const section = event.target;
      setAllOpen(!event.currentTarget.querySelector('details:not([open])'));
      // Bring the chosen topic into view without jumping to the last one on Expand all.
      if (section instanceof HTMLDetailsElement && section.open && section === requested.current) {
        section.scrollIntoView({ block: section.offsetHeight > innerHeight ? 'start' : 'nearest' });
      }
    }}>
    <header className="section-head"><h1>Data &amp; method</h1>
    <p className="intro">CMS stands for Compact Muon Solenoid. It’s a detector at CERN’s Large Hadron Collider. It records signals from particles produced in collisions.</p>
    <p className="intro">I built ParticleReplay in my spare time as a personal, non-commercial coding project using open CMS data. It is not affiliated with CERN or CMS.</p>
    <button className="method-toggle" onClick={event => {
      event.currentTarget.closest('article')?.querySelectorAll('details').forEach(section => { section.open = !allOpen; });
    }}>{allOpen ? 'Collapse all' : 'Expand all'}</button></header>
    <details><summary>Data sources &amp; credits</summary>
    <dl className="source-list">
      <div><dt>Replay &amp; Discover · 2010 collisions</dt>
        <dd>Dimuon event information derived from the Run2010B public Mu dataset</dd>
        <dd><RecordLink record={700}/> · <a href="https://doi.org/10.7483/OPENDATA.CMS.CB8H.MFFA">DOI: 10.7483/OPENDATA.CMS.CB8H.MFFA</a></dd></div>
      <div><dt>Tracks · 2011 collision</dt><dd>Higgs candidate events for use in education and outreach</dd>
        <dd><RecordLink record={300}/> · <a href="https://doi.org/10.7483/OPENDATA.CMS.N9MJ.QEEC">DOI: 10.7483/OPENDATA.CMS.N9MJ.QEEC</a></dd></div>
    </dl>
    <p className="source-credit">Both records: Thomas McCauley (2014), CERN Open Data Portal. Data: CC0 1.0.</p>
    <p><a href={notices ? `data:text/plain;charset=utf-8,${notices}` : `${import.meta.env.BASE_URL}THIRD_PARTY_NOTICES.md`}
      download={notices ? 'THIRD_PARTY_NOTICES.md' : undefined}>Data and software notices</a></p>
    <p className="source-credit">AI tools helped write and test the app’s code.</p>
    </details>
    <details><summary>Which events are included?</summary>
    <p>These are real CMS proton–proton collision events recorded in 2010. The educational selection requires exactly two muons, at least one high-quality global muon, and a pair mass between 2 and 110 GeV/c². It is not suitable for a full physics analysis.</p>
    <p>The source record describes 100,000 events. This exhibit uses the first published 10,000-row file in full, in source order. The first 32 rows load when you start. Moving past them, opening Discover, playing the sequence or opening Special moments loads the rest. The split is not a random sample. No rows were excluded.</p>
    <p>Special moments shows the narrowest opening, the widest opening, the highest calculated pair mass and the first pair in file order from 3.0 to under 3.2 GeV/c². These examples show contrasts, not how common each shape is.</p>
    </details><details><summary>How do I read the two directions?</summary>
    <p>A muon is a charged particle related to the electron. Each line starts at a common illustrative origin. Its direction comes from the published momentum (pₓ, pᵧ, p𝓏); its length does not show speed or energy. A solid line and circle mark muon 1; a dashed line and diamond mark muon 2. Either can have either charge.</p>
    <p>Think of momentum as an arrow. The three numbers tell you how far it points along each axis, in GeV/c. For example, in the first event both muons have negative p𝓏: both head the same way along the beam. Their pₓ signs differ, so they head opposite ways along x. These signs describe motion, independently of electric charge.</p>
    <p>The camera turns to face each pair before its directions appear. Both lie in the screen plane, so the opening arc shows their true spatial angle. When you orbit or switch to XY, a small reference keeps the true angle separate from the projected lines. In XY, +x points right, +y up, and z (the beam direction) is hidden. The optional cutaway is schematic. The CSV contains no detector hits or timing.</p>
    <p>The blue marks illustrate incoming protons. The flash marks their collision; the CSV records no flash or flight time. Protons and muons have mass, so they can approach the speed of light in vacuum but never reach it. The outgoing lines show the measured muon directions.</p>
    <p>The beginner guide uses three examples from the first 32 rows: the narrowest and widest angles, then the largest energy ratio. These choices do not tell us how rare an event is in the full dataset.</p>
    <p>Details → Pin &amp; compare puts the current pair beside the next one. Use the player or open another event in Discover to change the second pair. Both small diagrams show the true angle. The pin lasts until cleared or the page is reloaded.</p>
    </details><details><summary>What does Tracks show?</summary>
    <p>Tracks opens a separate CMS event from 13 October 2011: Run 178424, Event 666626491, the first entry in the published four-lepton display archive. Its four reconstructed global muons identify it as a four-muon candidate. This educational selection alone does not establish a Higgs decay.</p>
    <p>Each gold dot is a published hit position. Straight segments join hits associated with the same reconstructed track in source order; kinks in these joins are not measured changes of direction. “Hits only” removes the joins. Blue outlines are the front faces of listed electromagnetic and hadron calorimeter cells in the barrel and endcaps. The energy cut changes which faces are filled. Other detector collections and cells without entries are not drawn.</p>
    <p>The pink lines connect published global-muon display points from a fit using the tracking and muon systems. A muon can also have an inner track: the layer counts are not counts of distinct particles. All layers share one spatial scale in metres. The inner view crops long paths; “Full paths” keeps them in view. Neither the order of the scan nor point spacing represents flight time.</p>
    </details><details><summary>How is pair mass calculated?</summary>
    <p>Imagine moving alongside the pair so its total momentum is zero. The muons still move relative to one another. Their energy in this view includes that motion as well as both rest energies. Divide it by c² to get the pair’s mass. That mass is the same in every inertial frame, which is why it’s called invariant.</p>
    <p>GeV (gigaelectronvolt) measures energy. With c the speed of light in vacuum, GeV/c measures momentum and GeV/c² measures mass. The sign of a momentum component tells you which way it points along an axis. The sign of the electric charge, given in units of the elementary charge e, is independent of it.</p>
    <p>Add both energies and each pair of momentum components, then form the invariant below. Here c = 1; the interface restores conventional unit labels.</p>
    <p className="formula">M² = (E₁ + E₂)² − |p⃗₁ + p⃗₂|²</p>
    <p>The readout keeps the source value separate from this calculation. Differences can grow when two large squares nearly cancel. In this split the median absolute difference is 0.0000523 GeV/c²; the largest is 2.292 GeV/c². Displayed decimal places are not a measure of experimental precision.</p>
    </details><div className="independence">
    <p><a href="https://opendata.cern.ch/record/5101">CMS educational notebooks</a> · <a href="https://github.com/markusmade/particle-replay">ParticleReplay on GitHub</a></p>
    </div></article>;
}
