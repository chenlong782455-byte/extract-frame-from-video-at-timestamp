import type { ReactNode } from "react";
import type { PageContent } from "@/lib/content";
type Item = NonNullable<PageContent["sections"][number]["items"]>[number];
type Section = PageContent["sections"][number];
export function CopyText({ text }: { text: string }) {
  return <>{text.split(/(\[[^\]]+\]\([^)]+\))/g).map((part,i):ReactNode=>{
    const m=part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    return m?<a key={i} href={m[2]}>{m[1]}</a>:part;
  })}</>;
}
export function Items({items}:{items?:Item[]}) {
  return items?.length?<ul className="content-list">{items.map((item,i)=><li key={i}><strong>{item.title}</strong>{" "}<CopyText text={item.body}/></li>)}</ul>:null;
}
export function SectionBody({section}:{section:Section}) {
  return <><div className="copy-text">{(section.body||"").split(/\n\n+/).filter(Boolean).map((p,i)=><p key={i}><CopyText text={p}/></p>)}</div><Items items={section.items}/>{section.steps?.length?<ol className="content-steps">{section.steps.map((step,i)=><li key={i}><strong>{step.title}</strong>{" "}<CopyText text={step.body}/></li>)}</ol>:null}{section.table?<div className="table-scroll"><table className="data-table"><thead><tr>{section.table.columns.map((h,i)=><th key={i}>{h}</th>)}</tr></thead><tbody>{section.table.rows.map((row,i)=><tr key={i}>{row.cells.map((cell,j)=><td key={j}>{cell}</td>)}</tr>)}</tbody></table></div>:null}</>;
}
