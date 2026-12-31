import type { Meta, StoryObj } from "@storybook/react-vite";
import { AppSwitcher } from "../../preview-app/src/ui/app-switcher";

const meta = {
  title: "Shared/Layout/AppSwitcher",
  component: AppSwitcher,
} satisfies Meta<typeof AppSwitcher>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
