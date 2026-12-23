import type { Meta, StoryObj } from "@storybook/react-vite";
import { Icon, PageHeader } from "@wm-asset-workflows/ui-components";
import { CatalogText, SampleText, sampleText, useStoryText } from "./story-text";

/** Shows the back link, styled and mirrored in right-to-left layouts as the app's back links are. */
function BackLink() {
  const { t } = useStoryText();
  return (
    <a href="#projects" className="project-title-action" aria-label={t("asset.backToProjects")}>
      <Icon name="ArrowLeft" />
    </a>
  );
}

/** Shows a one-link breadcrumb trail. */
function Breadcrumb() {
  const { sample } = useStoryText();
  return (
    <nav aria-label={sample("Breadcrumb")}>
      <a href="#projects">{sample("All projects")}</a>
    </nav>
  );
}

const meta = {
  id: "shared-pageheader",
  title: "Shared/Layout/PageHeader",
  component: PageHeader,
  args: {
    title: sampleText("Project assets"),
    leading: <BackLink />,
    actions: (
      <button type="button" className="btn btn-sm">
        <CatalogText messageKey="asset.save" />
      </button>
    ),
  },
  argTypes: {
    leading: { control: false },
    actions: { control: false },
    navigation: { control: false },
    meta: { control: false },
    children: { control: false },
  },
} satisfies Meta<typeof PageHeader>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Detail: Story = {};
export const WithNavigation: Story = {
  args: {
    navigation: <Breadcrumb />,
    meta: (
      <p>
        <SampleText english="Four editable SVG assets" />
      </p>
    ),
    sticky: true,
  },
};
