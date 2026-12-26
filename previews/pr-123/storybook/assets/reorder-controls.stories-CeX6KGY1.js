import{n as e}from"./rolldown-runtime-sJBDdmOt.js";import{t}from"./react-DlPsW1c0.js";import{c as n,t as r}from"./src-ClEyXEvS.js";import{c as i,n as a,o,s}from"./iframe-DIWMlboM.js";function c(e){let[t,r]=(0,l.useState)([`Alpha`,`Beta`,`Gamma`]),{sample:a}=i(),o=(e,t)=>r(n=>{let r=[...n],i=r.splice(e,1)[0];return i!==void 0&&r.splice(e+t,0,i),r});return(0,u.jsx)(`ol`,{style:{display:`grid`,gap:`0.5rem`,paddingLeft:`1.5rem`},children:t.map((r,i)=>(0,u.jsx)(`li`,{children:(0,u.jsxs)(`span`,{style:{display:`inline-flex`,gap:`1rem`,alignItems:`center`},children:[(0,u.jsx)(`span`,{children:a(r)}),(0,u.jsx)(n,{...e,label:a(r),upDisabled:i===0,downDisabled:i===t.length-1,onMoveUp:()=>o(i,-1),onMoveDown:()=>o(i,1)})]})},r))})}var l,u,d,f,p,m,h;function g(){return(g=e((()=>{l=t(),r(),o(),u=a(),d={id:`shared-reordercontrols`,title:`Shared/Controls/ReorderControls`,component:n,args:{label:s(`item`)},argTypes:{onMoveUp:{control:!1},onMoveDown:{control:!1}}},f={render:e=>(0,u.jsx)(c,{...e})},p={args:{label:s(`first item`),upDisabled:!0}},m={args:{disabled:!0}},h=[`Interactive`,`Boundary`,`Disabled`],f.parameters={...f.parameters,docs:{...f.parameters?.docs,source:{originalSource:`{
  render: args => <ReorderExample {...args} />
}`,...f.parameters?.docs?.source}}},p.parameters={...p.parameters,docs:{...p.parameters?.docs,source:{originalSource:`{
  args: {
    label: sampleText("first item"),
    upDisabled: true
  }
}`,...p.parameters?.docs?.source}}},m.parameters={...m.parameters,docs:{...m.parameters?.docs,source:{originalSource:`{
  args: {
    disabled: true
  }
}`,...m.parameters?.docs?.source}}}})))()}g();export{p as Boundary,m as Disabled,f as Interactive,h as __namedExportsOrder,d as default};