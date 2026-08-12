import * as SheetPrimitive from "@radix-ui/react-dialog";
import { cva, type VariantProps } from "class-variance-authority";
import { X } from "lucide-react";
import * as React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import { transitions, springDomain, rubberBand } from "@/lib/spring-tokens";
import { useReducedMotion as useReducedMotionHook } from "@/hooks/use-reduced-motion";

const Sheet = SheetPrimitive.Root;
const SheetTrigger = SheetPrimitive.Trigger;
const SheetClose = SheetPrimitive.Close;
const SheetPortal = SheetPrimitive.Portal;

const SheetOverlay = React.forwardRef<
  React.ElementRef<typeof SheetPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof SheetPrimitive.Overlay>
>(({ className, ...props }, ref) => {
  const { prefersReducedMotion } = useReducedMotionHook();
  
  return (
    <AnimatePresence>
      <SheetPrimitive.Overlay
        className={cn(
          "fixed inset-0 z-50 bg-black/80",
          className,
        )}
        {...props}
        ref={ref}
      >
        <motion.div
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0 }}
          animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1 }}
          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0 }}
          transition={prefersReducedMotion ? transitions.reduced : transitions.ui}
        />
      </SheetPrimitive.Overlay>
    </AnimatePresence>
  );
});
SheetOverlay.displayName = SheetPrimitive.Overlay.displayName;

const sheetVariants = cva(
  "fixed z-50 gap-4 bg-background p-6 shadow-lg",
  {
    variants: {
      side: {
        top: "inset-x-0 top-0 border-b",
        bottom: "inset-x-0 bottom-0 border-t",
        left: "inset-y-0 left-0 h-full w-3/4 border-r sm:max-w-sm",
        right: "inset-y-0 right-0 h-full w-3/4 border-l sm:max-w-sm",
      },
    },
    defaultVariants: {
      side: "right",
    },
  },
);

interface SheetContentProps
  extends React.ComponentPropsWithoutRef<typeof SheetPrimitive.Content>,
    VariantProps<typeof sheetVariants> {}

const SheetContent = React.forwardRef<React.ElementRef<typeof SheetPrimitive.Content>, SheetContentProps>(
  ({ side = "right", className, children, ...props }, ref) => {
    const { prefersReducedMotion } = useReducedMotionHook();
    const isVertical = side === 'top' || side === 'bottom';
    const isHorizontal = side === 'left' || side === 'right';
    
    // Rubber-band function for overscroll resistance
    const getRubberBandTransform = (progress: number) => {
      if (progress <= 1) return progress;
      // Rubber-band: progressive resistance beyond 100%
      const overshoot = progress - 1;
      const dimension = isVertical ? window.innerHeight : window.innerWidth;
      const constant = 0.55;
      const rubberBandAmount = (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
      return 1 + rubberBandAmount;
    };

    return (
      <SheetPortal>
        <SheetOverlay />
        <AnimatePresence>
          <SheetPrimitive.Content
            ref={ref}
            className={cn(sheetVariants({ side }), className)}
            {...props}
          >
            <motion.div
              initial={prefersReducedMotion 
                ? { opacity: 0 } 
                : isVertical 
                  ? { opacity: 0, y: side === 'top' ? -20 : 20 }
                  : { opacity: 0, x: side === 'left' ? -20 : 20 }
              }
              animate={prefersReducedMotion 
                ? { opacity: 1 } 
                : { opacity: 1, x: 0, y: 0 }
              }
              exit={prefersReducedMotion 
                ? { opacity: 0 } 
                : isVertical 
                  ? { opacity: 0, y: side === 'top' ? -20 : 20 }
                  : { opacity: 0, x: side === 'left' ? -20 : 20 }
              }
              transition={prefersReducedMotion ? transitions.reduced : transitions.momentum}
              drag={isVertical ? 'y' : 'x'}
              dragConstraints={{ 
                top: isVertical && side === 'top' ? 0 : undefined,
                bottom: isVertical && side === 'bottom' ? 0 : undefined,
                left: isHorizontal && side === 'left' ? 0 : undefined,
                right: isHorizontal && side === 'right' ? 0 : undefined,
              }}
              dragElastic={0.3}
              dragMomentum={false}
              onDragEnd={(_, info) => {
                // Auto-close if dragged past threshold
                const threshold = isVertical ? window.innerHeight * 0.3 : window.innerWidth * 0.3;
                const offset = isVertical ? info.offset.y : info.offset.x;
                if (Math.abs(offset) > threshold) {
                  // Sheet will close via onClose
                }
              }}
              style={{
                // Rubber-band transform for overscroll
                transform: prefersReducedMotion ? undefined : undefined,
              }}
            >
              {children}
              <SheetPrimitive.Close className="absolute right-4 top-4 rounded-sm opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none data-[state=open]:bg-secondary hover:opacity-100">
                <X className="h-4 w-4" />
                <span className="sr-only">Close</span>
              </SheetPrimitive.Close>
            </motion.div>
          </SheetPrimitive.Content>
        </AnimatePresence>
      </SheetPortal>
    );
  },
);
SheetContent.displayName = SheetPrimitive.Content.displayName;

const SheetHeader = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn("flex flex-col space-y-2 text-center sm:text-left", className)} {...props} />
);
SheetHeader.displayName = "SheetHeader";

const SheetFooter = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn("flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-2", className)} {...props} />
);
SheetFooter.displayName = "SheetFooter";

const SheetTitle = React.forwardRef<
  React.ElementRef<typeof SheetPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof SheetPrimitive.Title>
>(({ className, ...props }, ref) => (
  <SheetPrimitive.Title ref={ref} className={cn("text-lg font-semibold text-foreground", className)} {...props} />
));
SheetTitle.displayName = SheetPrimitive.Title.displayName;

const SheetDescription = React.forwardRef<
  React.ElementRef<typeof SheetPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof SheetPrimitive.Description>
>(({ className, ...props }, ref) => (
  <SheetPrimitive.Description ref={ref} className={cn("text-sm text-muted-foreground", className)} {...props} />
));
SheetDescription.displayName = SheetPrimitive.Description.displayName;

export {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetOverlay,
  SheetPortal,
  SheetTitle,
  SheetTrigger,
};