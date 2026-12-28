import{n as e}from"./rolldown-runtime-sJBDdmOt.js";import{t}from"./react-DlPsW1c0.js";import{O as n,t as r}from"./src-1phxQAhI.js";import{a as i,c as a,n as o,o as s,s as c}from"./iframe-CU7hFpI0.js";function l(e){let[t,r]=(0,u.useState)(``),{sample:i}=a(),o=t?t.trim().length<3?i(`Use at least three characters.`):void 0:e.error;return(0,d.jsx)(n,{...e,error:o,children:(0,d.jsx)(`input`,{className:`wm-input`,value:t,onChange:e=>{r(e.target.value)}})})}var u,d,f,p,m,h,g;function _(){return(_=e((()=>{u=t(),r(),s(),d=o(),f={id:`shared-formfield`,title:`Shared/Controls/FormField`,component:n,parameters:{docs:{description:{component:`Product adapter over the published FieldGroup: required markers, inline layout, explicit description IDs and alert semantics. The central component owns label/control associations and simultaneous hint/error descriptions.`}}},args:{label:i(`project.header.nameLabel`),required:!0,hint:c(`Choose a short, recognizable name.`),children:(0,d.jsx)(`input`,{className:`wm-input`,defaultValue:`Geometric marks`})},argTypes:{label:{control:`text`},hint:{control:`text`},children:{control:!1}}},p={},m={args:{hintId:`project-hint`,errorId:`project-error`,error:c(`Use at least three characters.`)},render:e=>(0,d.jsx)(l,{...e})},h={args:{label:i(`asset.preview.gridSpacing`),inline:!0,required:!1,hint:void 0,children:(0,d.jsx)(`input`,{type:`number`,dir:`ltr`,className:`wm-input`,defaultValue:8,min:1,style:{width:80}})}},g=[`WithHint`,`WithError`,`Inline`],p.parameters={...p.parameters,docs:{...p.parameters?.docs,source:{originalSource:`{}`,...p.parameters?.docs?.source}}},m.parameters={...m.parameters,docs:{...m.parameters?.docs,source:{originalSource:`{
  args: {
    hintId: "project-hint",
    errorId: "project-error",
    error: sampleText("Use at least three characters.")
  },
  render: args => <ValidatedField {...args} />
}`,...m.parameters?.docs?.source}}},h.parameters={...h.parameters,docs:{...h.parameters?.docs,source:{originalSource:`{
  args: {
    label: catalogText("asset.preview.gridSpacing"),
    inline: true,
    required: false,
    hint: undefined,
    children: <input type="number" dir="ltr" className="wm-input" defaultValue={8} min={1} style={{
      width: 80
    }} />
  }
}`,...h.parameters?.docs?.source}}}})))()}_();export{h as Inline,m as WithError,p as WithHint,g as __namedExportsOrder,f as default};