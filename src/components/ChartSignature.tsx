import { usePlotArea, ZIndexLayer } from 'recharts';
import { LensMark } from './OlynxBrand';
export function PlotSignature({x,y,width,height}: {x:number;y:number;width:number;height:number}) {
  const size = Math.min(45,width*.16,height*.24);
  return <g aria-hidden="true" pointerEvents="none" fill="currentColor" direction="ltr">
    <g opacity=".05" transform={`translate(${x+width/2},${y+height/2})`}>
      <svg x={-size/2} y={-size*.65} width={size} height={size*.8}><LensMark/></svg>
      <text y={size*.52} textAnchor="middle" fontFamily="sans-serif" fontSize={size*.43}>Olynx</text>
    </g>
    <text x={x+width-4} y={y+height-5} textAnchor="end" fontFamily="sans-serif" fontSize={Math.min(11,width*.065)} opacity=".5">olynx.ir</text>
  </g>;
}
export function ChartSignature() {
  const plot = usePlotArea();
  return plot ? <ZIndexLayer zIndex={-1000}><PlotSignature {...plot}/></ZIndexLayer> : null;
}
