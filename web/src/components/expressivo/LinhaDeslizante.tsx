import { useInterface } from "../../i18n/interface";
import { useRef, useState } from "react";
import type { ReactNode } from "react";
import { ActionIcon, Button, Group } from "@mantine/core";
import { IconDots, IconX } from "@tabler/icons-react";
import { motion } from "motion/react";
import { useMovimentoReduzido } from "../../lib/contextoAparencia";
import "../../styles/AcoesDeslizantes.css";

type Acao = { rotulo: string; executar: () => void };

// O gesto revela atalhos; somente um clique explícito executa a ação.
export function LinhaDeslizante({children,abrir,acao,rotulo,acoes=[],disabled=false}:{children:ReactNode;abrir:()=>void;acao?:()=>void;rotulo?:string;acoes?:Acao[];disabled?:boolean}) {
    const ui = useInterface();
    const reduzir = useMovimentoReduzido();
    const [revelado,setRevelado] = useState(false);
    const inicio = useRef<{x:number;y:number;id:number}|null>(null);
    const suprimir = useRef(false);
    const atalhos = [...(acao && rotulo ? [{rotulo,executar:acao}] : []),...acoes];
    if (!atalhos.length) return <>{children}</>;
    return <div className="funilador-swipe-row">
        <div className="funilador-swipe-conteudo"
            onPointerDown={e=>{suprimir.current=false; inicio.current=e.isPrimary && e.button===0 && !disabled ? {x:e.clientX,y:e.clientY,id:e.pointerId}:null;}}
            onPointerCancel={()=>{inicio.current=null;suprimir.current=false;}}
            onPointerUp={e=>{const p=inicio.current;inicio.current=null;if(!p||p.id!==e.pointerId)return;const dx=e.clientX-p.x,dy=e.clientY-p.y;if(Math.abs(dx)>48&&Math.abs(dx)>Math.abs(dy)*1.5){suprimir.current=true;setRevelado(dx<0);}}}
            onClickCapture={e=>{if(suprimir.current&&e.detail>0){e.preventDefault();e.stopPropagation();suprimir.current=false;}}}
        >{children}</div>
        <ActionIcon className="funilador-swipe-expander" variant="subtle" size="lg" type="button" disabled={disabled} aria-expanded={revelado} aria-label={revelado?ui("Fechar ações rápidas"):ui("Mostrar ações rápidas")} onClick={()=>setRevelado(v=>!v)}>{revelado?<IconX size={17}/>:<IconDots size={19}/>}</ActionIcon>
        {revelado&&<motion.div className="funilador-swipe-actions" initial={reduzir?false:{opacity:0,x:10}} animate={{opacity:1,x:0}} transition={{duration:reduzir?0:.18}}><Group gap="xs" wrap="wrap"><Button size="xs" variant="light" disabled={disabled} onClick={()=>{setRevelado(false);abrir();}}>{ui("Abrir ↗")}</Button>{atalhos.map(a=><Button key={a.rotulo} size="xs" variant="default" disabled={disabled} onClick={()=>{setRevelado(false);a.executar();}}>{a.rotulo}</Button>)}</Group></motion.div>}
    </div>;
}
