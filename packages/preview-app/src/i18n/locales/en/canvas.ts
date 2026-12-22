/** The English text for the canvas section. */
export default {
  showGrid: "Show grid",
  hideGrid: "Hide grid",
  tooltip: {
    title: "Element {{number}} · <name>{{element}}</name>",
    position: "X {{x, number(useGrouping: false)}}, Y {{y, number(useGrouping: false)}}",
    size: "{{width, number(useGrouping: false)}} × {{height, number(useGrouping: false)}}",
    rotation: "{{angle, number(useGrouping: false)}}°",
  },
  shapeEdit: {
    point: "Point {{number}}",
    bannerVertices:
      "Shape edit mode · Element {{number}} (<name>{{element}}</name>) — drag vertices, Esc to exit",
    bannerEndpoints:
      "Shape edit mode · Element {{number}} (<name>{{element}}</name>) — drag endpoints, Esc to exit",
    bannerGeometry:
      "Shape edit mode · Element {{number}} (<name>{{element}}</name>) — edit geometry in the panel, Esc to exit",
    dragVertices: "Drag vertices",
    dragEndpoints: "Drag endpoints",
    useEditorControls: "Use the element editor geometry controls",
    addSide: "+ Add side",
    addSideTitle: "Add a point on the longest edge",
  },
};
