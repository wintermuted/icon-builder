import{n as e}from"./rolldown-runtime-sJBDdmOt.js";import{t}from"./react-DlPsW1c0.js";import{n,t as r}from"./src-DKvL_DtV.js";import{a as i,c as a,n as o,o as s,s as c}from"./iframe-DdSmygRV.js";function l({value:e}){let{sample:t}=a();return(0,p.jsx)(`p`,{children:(0,p.jsx)(`output`,{children:e?t(`Added {{shape}}`,{shape:e}):t(`Choose a shape, then add it.`)})})}function u(e){let[t,r]=(0,f.useState)(null);return(0,p.jsxs)(`div`,{children:[(0,p.jsx)(n,{...e,onAction:e=>r(e)}),(0,p.jsx)(l,{value:t})]})}function d(e){let[t,r]=(0,f.useState)(e.options),[i,o]=(0,f.useState)(null),{sample:s}=a();return(0,p.jsxs)(`div`,{children:[(0,p.jsx)(n,{...e,options:t,onAction:o}),(0,p.jsx)(`button`,{className:`btn btn-sm`,type:`button`,onClick:()=>r(e=>e.filter(e=>e.value!==`circle`)),children:s(`Remove Circle`)}),(0,p.jsx)(`button`,{className:`btn btn-sm`,type:`button`,onClick:()=>r([]),children:s(`Clear options`)}),(0,p.jsx)(`button`,{className:`btn btn-sm`,type:`button`,onClick:()=>r(e.options),children:s(`Restore options`)}),(0,p.jsx)(l,{value:i})]})}var f,p,m,h,g,_,v,y,b;function x(){return(x=e((()=>{f=t(),r(),s(),p=o(),{useArgs:m}=__STORYBOOK_MODULE_PREVIEW_API__,h={id:`shared-splitbutton`,title:`Shared/Controls/SplitButton`,component:n,args:{actionLabel:i(`editor.actions.addElement`),menuLabel:c(`Choose shape`),value:`rect`,options:[{value:`rect`,label:i(`editor.actions.shapes.rect`),icon:`Square`},{value:`circle`,label:i(`editor.actions.shapes.circle`),icon:`Circle`},{value:`path`,label:i(`editor.actions.shapes.path`),icon:`PenLine`}]},argTypes:{options:{control:!1},onAction:{control:!1},onValueChange:{control:!1},buttonProps:{control:!1}},render:function(e){let[,t]=m();return(0,p.jsx)(u,{...e,onValueChange:e=>t({value:e})})}},g={},_={args:{disabled:!0}},v={args:{options:[],value:void 0}},y={args:{value:void 0,defaultValue:`rect`},render:e=>(0,p.jsx)(d,{...e})},b=[`Default`,`Disabled`,`Empty`,`ChangingOptions`],g.parameters={...g.parameters,docs:{...g.parameters?.docs,source:{originalSource:`{}`,...g.parameters?.docs?.source}}},_.parameters={..._.parameters,docs:{..._.parameters?.docs,source:{originalSource:`{
  args: {
    disabled: true
  }
}`,..._.parameters?.docs?.source}}},v.parameters={...v.parameters,docs:{...v.parameters?.docs,source:{originalSource:`{
  args: {
    options: [],
    value: undefined
  }
}`,...v.parameters?.docs?.source}}},y.parameters={...y.parameters,docs:{...y.parameters?.docs,source:{originalSource:`{
  args: {
    value: undefined,
    defaultValue: "rect"
  },
  render: args => <ChangingOptionsExample {...args} />
}`,...y.parameters?.docs?.source}}}})))()}x();export{y as ChangingOptions,g as Default,_ as Disabled,v as Empty,b as __namedExportsOrder,h as default};