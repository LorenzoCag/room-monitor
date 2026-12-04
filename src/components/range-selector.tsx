import { RANGES, type RangeKey } from "@/lib/config";
import { SegmentedControl } from "./segmented-control";

type Props = { value: RangeKey; onChange: (range: RangeKey) => void };

const OPTIONS = (Object.keys(RANGES) as RangeKey[]).map((key) => ({
  key,
  label: RANGES[key].label,
}));

export function RangeSelector({ value, onChange }: Props) {
  return <SegmentedControl label="Time range" value={value} onChange={onChange} options={OPTIONS} />;
}
