import type { Meta, StoryObj } from "@storybook/react-vite";
import { AppSwitcher } from "../../preview-app/src/ui/app-switcher";

const meta = {
  title: "App/Footer/App switcher",
  component: AppSwitcher,
} satisfies Meta<typeof AppSwitcher>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
