import { Select } from "@mantine/core";
import { useInterface } from "../i18n/interface";

export type Moeda = "BRL" | "USD";

export function SeletorMoedaPreferencial({ value, onChange, disabled = false }: {
    value: Moeda; onChange: (value: Moeda) => void; disabled?: boolean;
}) {
    const ui = useInterface();
    return <Select label={ui("Moeda preferencial")} description={ui("Preferência para futuros contratos. Não altera projetos existentes.")} value={value} allowDeselect={false} disabled={disabled} data={[{value:"BRL",label:ui("BRL — Real brasileiro")},{value:"USD",label:ui("USD — Dólar americano")}]} onChange={v => { if (v === "BRL" || v === "USD") onChange(v); }} />;
}
