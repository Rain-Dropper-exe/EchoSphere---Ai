// client/src/ui/Tabs.tsx
// Tabbed navigation primitive built on Radix Tabs.

import * as TabsPrimitive from '@radix-ui/react-tabs';
import { cn } from './cn';

export const Tabs = TabsPrimitive.Root;
export const TabsContent = TabsPrimitive.Content;

export function TabsList({ className, ...props }: TabsPrimitive.TabsListProps) {
  return (
    <TabsPrimitive.List
      className={cn(
        'inline-flex items-center gap-1 rounded-[12px] bg-surface-2 p-1',
        className,
      )}
      {...props}
    />
  );
}

export function TabsTrigger({ className, ...props }: TabsPrimitive.TabsTriggerProps) {
  return (
    <TabsPrimitive.Trigger
      className={cn(
        'inline-flex cursor-pointer items-center justify-center rounded-[8px] px-3 py-1.5 text-xs font-semibold text-text-muted transition duration-150 ease-out hover:text-text data-[state=active]:bg-surface-1 data-[state=active]:text-text data-[state=active]:shadow-soft',
        className,
      )}
      {...props}
    />
  );
}
