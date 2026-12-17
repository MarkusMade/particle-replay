import type { Collision } from '../data/events';
import { pairTotals } from '../physics/mass';
import { RecordLink } from './RecordLink';

export function Inspect({ page, data, particle }: {
  page: 'values' | 'mass' | 'source' | 'calculation'; data: Collision; particle: number | null;
}) {
  if (page === 'source') return <section className="published" aria-label="Published measurements">
    <p className="source-line">Run {data.run} · Event {data.event}</p>
    <table data-active-muon={particle}><caption className="sr-only">Published muon measurements</caption>
      <thead><tr><th scope="col">Quantity</th><th scope="col">Muon 1</th><th scope="col">Muon 2</th></tr></thead>
      <tbody>{['Charge (e)', 'Energy (GeV)', 'x', 'y', 'z'].map((label, i) =>
        <tr key={label}><th scope="row">{i < 2 ? label : <>p<sub>{label}</sub> (GeV/c)</>}</th>
          {data.muons.map((m, j) => <td key={j}>{i ? m.printed[i - 1] : m.charge === '1' ? '+1' : '−1'}</td>)}</tr>)}</tbody>
    </table>
    <p className="caption">Charge is in units of e. For momentum (p), read z along the beam, x and y across it. A minus sign means the opposite way along that axis.</p>
    <p className="source-line">MuRun2010B_0.csv · line {data.line}<br/><RecordLink record={700}/></p>
  </section>;
  const [a, b] = data.muons;
  if (page === 'calculation') {
    const { energy, momentum2 } = pairTotals(a.vector, b.vector);
    return <section className="mass-steps" aria-label="From two muons to one mass">
      <dl>
        <div><dt>Add the energies: <span className="m1">{a.printed[0]}</span> + <span className="m2">{b.printed[0]}</span></dt>
          <dd>E ≈ {energy.toFixed(5)} GeV</dd></div>
        <div><dt>Add the momentum arrows along x, y and z. Take the length of the resulting arrow.</dt>
          <dd>p ≈ {Math.sqrt(momentum2).toFixed(5)} GeV/c</dd></div>
        <div><dt>Remove the motion of the pair as a whole. In units where the speed of light is 1:</dt>
          <dd>M = √(E² − p²) ≈ {data.mass.toFixed(5)} GeV/c²</dd></div>
      </dl>
      <p>We use the full inputs before rounding the displayed totals.</p>
    </section>;
  }
  if (page === 'mass') {
    const delta = data.mass - Number(data.sourceMass);
    return <section aria-label="Pair mass check">
      <p className="caption">We add energies and momentum arrows, not the two masses. Results in GeV/c²:</p>
      <dl className="mass-readout">
        <div><dt>Calculated</dt><dd>{data.mass.toFixed(5)}</dd></div>
        <div><dt>Published</dt><dd>{data.sourceMass}</dd></div>
        <div><dt>Calculated − published</dt><dd>{delta >= 0 ? '+' : '−'}{Math.abs(delta).toPrecision(3)}</dd></div>
      </dl>
      <p className="caption">The published inputs are rounded, so the two results can differ.</p>
    </section>;
  }
  const firstShare = 100 * a.vector[0] / (a.vector[0] + b.vector[0]);
  return <section className="measurements" aria-label="Measured energies">
    <dl className="energy-readout">{data.muons.map((muon, i) => <div key={i}>
      <dt>Muon {i + 1} · {muon.charge === '1' ? '+1' : '−1'}e</dt><dd>{muon.printed[0]} <small>GeV</small></dd>
    </div>)}</dl>
    <div className="energy-share" aria-hidden="true"><span style={{ width: `${firstShare}%` }}/></div>
    <p className="caption">Muon {firstShare >= 50 ? 1 : 2}: {Math.max(firstShare, 100 - firstShare).toFixed(1)}% of the pair’s energy.</p>
  </section>;
}
