export function RecordLink({ record }: { record: 300 | 700 }) {
  return <a className="record-link" href={`https://opendata.cern.ch/record/${record}`}>
    CERN Open Data · {record}
  </a>;
}
