import{n as e}from"./rolldown-runtime-sJBDdmOt.js";import{t}from"./react-DlPsW1c0.js";import{i as n,t as r,u as i}from"./src-BlmI_HI7.js";import{c as a,i as o,n as s,o as c,s as l}from"./iframe-CK5Ds1NL.js";function u({edge:e=!1,...t}){let r=(0,f.useRef)(null),i=(0,f.useId)(),{sample:o}=a();return(0,p.jsxs)(`div`,{style:e?{position:`fixed`,insetBlockEnd:8,insetInlineEnd:8}:void 0,children:[(0,p.jsx)(`button`,{className:`btn btn-sm`,ref:r,popoverTarget:i,"aria-controls":i,"aria-expanded":`false`,children:o(`Open controls`)}),(0,p.jsx)(n,{...t,id:i,anchorRef:r})]})}function d(){let{t:e}=a();return(0,p.jsx)(i,{label:e(`editor.element.opacityLabel`),min:0,max:1,step:.01,defaultValue:.5})}var f,p,m,h,g,_,v;function y(){return(y=e((()=>{f=t(),r(),c(),p=s(),m={id:`shared-anchoredpopover`,title:`Shared/Overlays/AnchoredPopover`,component:n,args:{anchorRef:{current:null},"aria-label":l(`Preview controls`),children:(0,p.jsx)(d,{})},argTypes:{anchorRef:{control:!1},children:{control:!1},onOpenChange:{control:!1}},render:e=>(0,p.jsx)(u,{...e})},h={},g={parameters:{layout:`fullscreen`},render:e=>(0,p.jsx)(u,{...e,edge:!0})},_={args:{style:{width:360},children:(0,p.jsxs)(`div`,{children:[(0,p.jsx)(`h3`,{children:(0,p.jsx)(o,{english:`Preview controls`})}),Array.from({length:20},(e,t)=>(0,p.jsx)(`p`,{children:(0,p.jsx)(o,{english:`Additional setting ${t+1}: scrollable content stays within the available viewport.`})},t))]})}},v=[`Default`,`ViewportEdge`,`LongContent`],h.parameters={...h.parameters,docs:{...h.parameters?.docs,source:{originalSource:`{}`,...h.parameters?.docs?.source}}},g.parameters={...g.parameters,docs:{...g.parameters?.docs,source:{originalSource:`{
  parameters: {
    layout: "fullscreen"
  },
  render: args => <PopoverExample {...args} edge />
}`,...g.parameters?.docs?.source}}},_.parameters={..._.parameters,docs:{..._.parameters?.docs,source:{originalSource:`{
  args: {
    style: {
      width: 360
    },
    children: <div>
        <h3>
          <SampleText english="Preview controls" />
        </h3>
        {Array.from({
        length: 20
      }, (_, index) => <p key={index}>
            <SampleText english={\`Additional setting \${index + 1}: scrollable content stays within the available viewport.\`} />
          </p>)}
      </div>
  }
}`,..._.parameters?.docs?.source}}}})))()}y();export{h as Default,_ as LongContent,g as ViewportEdge,v as __namedExportsOrder,m as default};