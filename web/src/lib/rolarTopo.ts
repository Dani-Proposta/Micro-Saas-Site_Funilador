import type { MouseEvent } from 'react';
// Reativar a rota atual conserva filtros, formulários e estado da página.
export function rolarSeRotaAtual(evento:MouseEvent, rota:string, reduzir:boolean):void {
    if(evento.defaultPrevented||evento.button!==0||evento.ctrlKey||evento.metaKey||evento.shiftKey||evento.altKey)return;
    const normal=(s:string)=>s.replace(/\/+$/,'')||'/';
    if(normal(window.location.pathname)!==normal(rota))return;
    evento.preventDefault();
    const behavior=reduzir?'instant':'smooth';
    window.scrollTo({top:0,behavior});
    const main=document.querySelector('main');
    if(main&&main.scrollHeight>main.clientHeight)main.scrollTo({top:0,behavior});
}
