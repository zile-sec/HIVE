import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, MapPin, ShieldCheck, Phone, Navigation } from "lucide-react";
import { BatchedOrder } from "@/utils/orderClustering";
import { OtpVerificationKeypad } from "./OtpVerificationKeypad";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface MissionControlPanelProps {
  batch: BatchedOrder;
  onClose: () => void;
  currentLat: number;
  currentLng: number;
  isInAppNavigating: boolean;
  onNavigateToggle: (state: boolean) => void;
  onPickupConfirmed?: (pickupLat: number, pickupLng: number) => void;
  legData?: Array<{ duration: number; distance: number }>; // Mapbox leg data
}

interface ActiveStep {
  type: "pickup" | "dropoff";
  location: string;
  customerName?: string;
  customerPhone?: string;
  distance: string;
  estimatedTime?: string;
}

export const MissionControlPanel = ({
  batch,
  onClose,
  currentLat,
  currentLng,
  isInAppNavigating,
  onNavigateToggle,
  onPickupConfirmed,
  legData,
}: MissionControlPanelProps) => {
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [completedSteps, setCompletedSteps] = useState<Set<number>>(new Set());
  const [showOtpKeypad, setShowOtpKeypad] = useState(false);
  const [showPickupOtpKeypad, setShowPickupOtpKeypad] = useState(false);
  const [pickupOtpVerified, setPickupOtpVerified] = useState(false);
  const [activeStep, setActiveStep] = useState<ActiveStep | null>(null);
  const [pickupConfirmed, setPickupConfirmed] = useState(false);

  // Initialize active step with Mapbox leg data when available
  useEffect(() => {
    const step = batch.dropoffs[currentStepIndex];
    if (currentStepIndex === 0) {
      let distance = "calculating...";
      let estimatedTime: string | undefined;

      if (legData && legData[0]) {
        const leg = legData[0];
        const distanceKm = (leg.distance / 1000).toFixed(1);
        const minutes = Math.ceil(leg.duration / 60);
        distance = `⏱️ ${minutes} mins (${distanceKm} km) to Pickup`;
        estimatedTime = `${minutes} min`;
      }

      setActiveStep({
        type: "pickup",
        location: batch.pickupSmeNam || "Pickup Location",
        distance,
        estimatedTime,
      });
    } else if (step) {
      let distance = `${(Math.random() * 3 + 0.5).toFixed(1)} km`;
      let estimatedTime: string | undefined;

      // Use leg data if available (leg 1 is pickup->first dropoff, etc)
      if (legData && legData[1]) {
        const leg = legData[1];
        const distanceKm = (leg.distance / 1000).toFixed(1);
        const minutes = Math.ceil(leg.duration / 60);
        distance = `⏱️ ${minutes} mins (${distanceKm} km) to Dropoff`;
        estimatedTime = `${minutes} min`;
      }

      setActiveStep({
        type: "dropoff",
        location: step.customer,
        customerName: step.customer,
        customerPhone: step.phone,
        distance,
        estimatedTime,
      });
    }
  }, [currentStepIndex, batch, legData]);

  const handleVerifyPickupOtp = async (otp: string): Promise<boolean> => {
    try {
      const orderId = batch.orderIds[0];
      if (!orderId) {
        toast.error("Order not found");
        return false;
      }

      const { data, error } = await supabase.rpc("verify_delivery_pin", {
        p_order_id: orderId,
        p_input_pin: otp,
      });

      if (error) {
        toast.error("❌ Incorrect pickup PIN. Get the PIN from the vendor.");
        return false;
      }

      setPickupOtpVerified(true);
      setPickupConfirmed(true);
      setShowPickupOtpKeypad(false);

      // Update order pickup status in DB
      await supabase
        .from("orders")
        .update({
          delivery_status: "picked_up",
          picked_up_at: new Date().toISOString()
        })
        .eq("id", orderId);

      toast.success("✅ Pickup verified! Proceed to delivery.");
      return true;
    } catch (err) {
      toast.error("Failed to verify pickup PIN. Try again.");
      return false;
    }
  };

  const handleVerifyOtp = async (otp: string): Promise<boolean> => {
    try {
      const orderId = batch.orderIds[currentStepIndex];
      if (!orderId) {
        console.error("[MissionControlPanel] No order ID for step:", currentStepIndex);
        toast.error("Error: Order not found");
        return false;
      }

      if (import.meta.env.DEV) console.log("[MissionControlPanel] Verifying handoff PIN via RPC", {
        orderId,
        otpLength: otp.length,
        stepIndex: currentStepIndex,
      });

      // Invoke secure RPC to verify delivery PIN
      const { data, error } = await supabase.rpc("verify_delivery_pin", {
        p_order_id: orderId,
        p_input_pin: otp,
      });

      if (error) {
        console.error("[MissionControlPanel] RPC verify_delivery_pin failed:", {
          message: error.message,
          code: error.code,
          orderId,
        });
        toast.error(`❌ Incorrect handoff PIN. Re-verify with customer.`);
        return false;
      }

      // Success: Mark step as completed
      setCompletedSteps((prev) => new Set([...prev, currentStepIndex]));
      toast.success("✅ PIN verified. Delivery confirmed!");

      // Auto-advance to next stop
      const nextIndex = currentStepIndex + 1;
      if (nextIndex < batch.dropoffs.length) {
        setCurrentStepIndex(nextIndex);
        console.log("[MissionControlPanel] Auto-advancing to next stop:", nextIndex + 1);
      } else {
        if (import.meta.env.DEV) console.log("[MissionControlPanel] All deliveries complete!");
        toast.success("🎉 All deliveries complete!");
      }

      setShowOtpKeypad(false);
      return true;
    } catch (err: any) {
      console.error("[MissionControlPanel] Exception verifying OTP:", {
        message: err.message,
        stack: err.stack,
      });
      toast.error("❌ Failed to verify PIN. Try again.");
      return false;
    }
  };


  const getMapsUrl = () => {
    // Format: origin=currentLat,currentLng&waypoints=pickupLat,pickupLng&destination=dropoffLat,dropoffLng
    const origin = `${currentLat},${currentLng}`;
    const pickupWaypoint = `${batch.pickupLat || -15.3875},${batch.pickupLng || 28.3228}`;

    if (activeStep?.type === "pickup") {
      // Route to pickup: origin → waypoint (pickup) as destination
      return `https://www.google.com/maps/dir/?api=1&origin=${origin}&destination=${pickupWaypoint}`;
    }

    // Route to dropoff: origin → waypoint (pickup) → destination (dropoff)
    const step = batch.dropoffs[currentStepIndex - 1];
    if (step) {
      const destination = `${step.lat || -15.3875},${step.lng || 28.3228}`;
      return `https://www.google.com/maps/dir/?api=1&origin=${origin}&waypoints=${pickupWaypoint}&destination=${destination}`;
    }

    return "https://www.google.com/maps";
  };

  return (
    <motion.div
      initial={{ y: "100%" }}
      animate={{ y: 0 }}
      exit={{ y: "100%" }}
      transition={{ type: "spring", damping: 28, stiffness: 260 }}
      className="fixed bottom-0 left-0 right-0 h-[30vh] rounded-t-3xl z-40 flex flex-col overflow-hidden shadow-2xl border-t-4"
      style={{
        backgroundColor: "#FFFBF2",
        borderColor: "#B37C1C",
      }}
    >
      {/* Header Bar */}
      <div className="h-14 px-4 sm:px-6 py-3 flex items-center justify-between border-b shrink-0" style={{ borderColor: "#D4A574" }}>
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0" style={{ background: "linear-gradient(135deg, #B37C1C 0%, #1a1a2e 100%)" }}>
            <Navigation size={16} style={{ color: "#FFFBF2" }} />
          </div>
          <div>
            <p className="text-xs font-bold" style={{ color: "#0F1A35" }}>
              MISSION ACTIVE
            </p>
            <p className="text-xs" style={{ color: "#0F1A35/60" }}>
              Step {currentStepIndex + 1} of {batch.dropoffs.length + 1}
            </p>
          </div>
        </div>
        <motion.button
          onClick={onClose}
          whileHover={{ scale: 1.1 }}
          whileTap={{ scale: 0.95 }}
          className="p-2 rounded-lg transition-all flex-shrink-0"
          style={{ backgroundColor: "#F5F0E8" }}
        >
          <X size={16} style={{ color: "#0F1A35" }} />
        </motion.button>
      </div>

      {/* Content Area */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-3 flex flex-col justify-between min-h-0">
        {/* Next Stop Display */}
        <AnimatePresence mode="wait">
          {activeStep && (
            <motion.div
              key={`${activeStep.type}-${activeStep.location}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-3"
            >
              {/* Step Type Badge */}
              <div className="flex items-center gap-2">
                <MapPin size={16} style={{ color: "#B37C1C" }} />
                <span
                  className="text-xs font-bold uppercase tracking-widest"
                  style={{ color: activeStep.type === "pickup" ? "#0F1A35" : "#B37C1C" }}
                >
                  {activeStep.type === "pickup" ? "NEXT: PICKUP" : "NEXT: DROP-OFF"}
                </span>
              </div>

              {/* Location Name */}
              <h3 className="text-lg font-bold" style={{ color: "#0F1A35" }}>
                {activeStep.location}
              </h3>

              {/* Order Details (after pickup confirmed) */}
              {pickupConfirmed && activeStep.type === "pickup" && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  className="p-2 rounded-lg"
                  style={{ backgroundColor: "rgba(179, 124, 28, 0.1)", borderColor: "#D4A574", borderWidth: "1px" }}
                >
                  <p className="text-xs font-bold" style={{ color: "#0F1A35" }}>
                    📦 Order Details
                  </p>
                  <p className="text-sm font-bold mt-1" style={{ color: "#B37C1C" }}>
                    Order #{batch.batchId?.slice(0, 8).toUpperCase() || "12345"}
                  </p>
                  <p className="text-xs mt-1" style={{ color: "#0F1A35/70" }}>
                    {batch.orderCount} item{batch.orderCount !== 1 ? "s" : ""} ready for pickup
                  </p>
                </motion.div>
              )}

              {/* Customer Phone (if dropoff) */}
              {activeStep.customerPhone && (
                <div className="flex items-center gap-2 text-xs" style={{ color: "#0F1A35/70" }}>
                  <Phone size={12} />
                  <span>{activeStep.customerPhone}</span>
                </div>
              )}

              {/* Distance & Time */}
              <div className="flex items-center gap-3 text-sm font-bold" style={{ color: "#B37C1C" }}>
                <span>📍 {activeStep.distance}</span>
                {activeStep.estimatedTime && <span>⏱️ {activeStep.estimatedTime}</span>}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Action Buttons */}
        <div className="space-y-2 flex-shrink-0">
          {/* Primary: Google Maps Navigation */}
          <a
            href={getMapsUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full py-3 rounded-xl font-bold text-base transition-all text-white flex items-center justify-center gap-2 no-underline"
            style={{
              background: "linear-gradient(135deg, #B37C1C 0%, #1a1a2e 100%)",
              boxShadow: "0 4px 12px rgba(179, 124, 28, 0.3)",
            }}
          >
            <MapPin size={18} />
            🗺️ OPEN IN GOOGLE MAPS
          </a>

          {/* Secondary: Pickup/Dropoff Confirmation */}
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => {
              if (activeStep?.type === "pickup" && !pickupConfirmed) {
                setShowPickupOtpKeypad(true);
              } else if (activeStep?.type === "dropoff") {
                setShowOtpKeypad(true);
              } else if (pickupConfirmed && activeStep?.type === "pickup") {
                setCurrentStepIndex(1);
                setPickupConfirmed(false);
                toast.success("Moving to deliveries...");
              }
            }}
            className="w-full py-2 rounded-lg font-bold text-sm transition-all flex items-center justify-center gap-2 border"
            style={{
              backgroundColor: "rgba(179, 124, 28, 0.1)",
              borderColor: "#B37C1C",
              color: "#0F1A35",
            }}
          >
            <ShieldCheck size={16} />
            {activeStep?.type === "pickup" && !pickupConfirmed && !showPickupOtpKeypad
              ? "🔒 GET PICKUP PIN"
              : activeStep?.type === "pickup" && !pickupConfirmed && showPickupOtpKeypad
              ? "Waiting for PIN..."
              : activeStep?.type === "pickup" && pickupConfirmed
              ? "✅ PICKED UP — DELIVER NOW"
              : "✅ CONFIRM DELIVERY"}
          </motion.button>
        </div>
      </div>

      {/* Pickup OTP Keypad Modal */}
      <AnimatePresence>
        {showPickupOtpKeypad && (
          <OtpVerificationKeypad
            orderId={batch.orderIds[0] || 0}
            customerName={activeStep?.location || "Vendor"}
            otpType="pickup"
            onVerify={handleVerifyPickupOtp}
            onFail={async () => {
              toast.error("Pickup verification failed. Contact support.");
              return false;
            }}
            onCancel={() => setShowPickupOtpKeypad(false)}
          />
        )}
      </AnimatePresence>

      {/* Delivery OTP Keypad Modal */}
      <AnimatePresence>
        {showOtpKeypad && (
          <OtpVerificationKeypad
            orderId={batch.orderIds[currentStepIndex] || currentStepIndex}
            customerName={activeStep?.location || "Customer"}
            otpType={activeStep?.type === "pickup" ? "pickup" : "dropoff"}
            onVerify={handleVerifyOtp}
            onFail={async () => {
              toast.error("Delivery failed. Contact support.");
              return false;
            }}
            onCancel={() => setShowOtpKeypad(false)}
          />
        )}
      </AnimatePresence>
    </motion.div>
  );
};

export default MissionControlPanel;
