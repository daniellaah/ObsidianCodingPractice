// Coss UI registry patterns (https://coss.com/ui), scoped to the Obsidian theme.
import { forwardRef, useState, type ComponentProps, type ComponentPropsWithoutRef, type ReactNode } from 'react'
import { Checkbox as Check } from '@base-ui/react/checkbox'
import { Input as BaseInput } from '@base-ui/react/input'
import { Menu } from '@base-ui/react/menu'
import { Progress as Meter } from '@base-ui/react/progress'
import { Tabs as Tab } from '@base-ui/react/tabs'
import { Check as CheckIcon } from 'lucide-react'
import { clsx } from 'clsx'

type ButtonProps = ComponentPropsWithoutRef<'button'> & { variant?: 'outline' | 'ghost' | 'default' }

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button({ variant = 'outline', type = 'button', className, ...props }, ref) {
  return <button ref={ref} type={type} data-slot="button" data-variant={variant} className={clsx('cp-button', className)} {...props}/>
})
export const Input = forwardRef<HTMLInputElement, ComponentPropsWithoutRef<'input'>>(function Input({ className, ...props }, ref) {
  return <BaseInput ref={ref} data-slot="input" className={clsx('cp-input', className)} {...props}/>
})
export function Badge({ className, ...props }: ComponentProps<'span'>) {
  return <span data-slot="badge" className={clsx('cp-badge', className)} {...props}/>
}
export function Checkbox(props: ComponentProps<typeof Check.Root>) {
  return <Check.Root data-slot="checkbox" className="cp-check" {...props}>
    <Check.Indicator><CheckIcon size={12} strokeWidth={3}/></Check.Indicator>
  </Check.Root>
}
export const Tabs = Tab.Root
export const TabsContent = Tab.Panel
export function TabsList({ children, ...props }: ComponentProps<typeof Tab.List>) {
  return <Tab.List data-slot="tabs-list" className="cp-tabs-list" activateOnFocus {...props}>
    {children}<Tab.Indicator className="cp-tab-indicator"/>
  </Tab.List>
}
export function TabsTrigger(props: ComponentProps<typeof Tab.Tab>) {
  return <Tab.Tab data-slot="tabs-tab" className="cp-tab" {...props}/>
}
export function Progress(props: ComponentProps<typeof Meter.Root>) {
  return <Meter.Root data-slot="progress" {...props}><Meter.Track className="cp-progress">
    <Meter.Indicator className="cp-progress-value"/>
  </Meter.Track></Meter.Root>
}
export function ActionMenu({ label, children, items, iconOnly = false }: {
  label: string; children: ReactNode; items: { name: string; action: () => void }[]; iconOnly?: boolean
}) {
  const [trigger, setTrigger] = useState<HTMLElement | null>(null)
  return <Menu.Root modal={false}>
    <Menu.Trigger ref={setTrigger} render={<Button variant="ghost"/>} aria-label={label} title={iconOnly ? label : undefined}>{children}</Menu.Trigger>
    <Menu.Portal container={trigger?.ownerDocument.body}>
      <Menu.Positioner className="cp-menu-positioner" align="end" sideOffset={4}>
        <Menu.Popup className="cp-ui cp-menu" finalFocus={() => trigger}>
          {items.map(item => <Menu.Item className="cp-menu-item" key={item.name} onClick={item.action}>{item.name}</Menu.Item>)}
        </Menu.Popup>
      </Menu.Positioner>
    </Menu.Portal>
  </Menu.Root>
}
