import { motion } from "framer-motion";
import { Store, Video, Landmark, Bot, Warehouse, Truck, ArrowRight } from "lucide-react";

const features = [
  {
    title: "Storefront Management",
    subtitle: "Professional cataloging for physical goods, digital slots, and bookable services in one unified space.",
    icon: Store,
    color: "bg-emerald-50 border-emerald-200",
    iconColor: "text-emerald-700",
    iconBg: "bg-emerald-100",
    size: "lg",
  },
  {
    title: "Creator Studio",
    subtitle: "Transform everyday photos and raw videos into interactive, shoppable social media experiences.",
    icon: Video,
    color: "bg-orange-50 border-orange-200",
    iconColor: "text-orange-700",
    iconBg: "bg-orange-100",
    size: "md",
  },
  {
    title: "Digital Ledger & Payouts",
    subtitle: "Automated transaction tracking with instant, frictionless Mobile Money settlements.",
    icon: Landmark,
    color: "bg-blue-50 border-blue-200",
    iconColor: "text-blue-700",
    iconBg: "bg-blue-100",
    size: "md",
  },
  {
    title: "Automated Secretary",
    subtitle: "Instantly generate professional text-based receipts and coordinate trackable logistics for every order.",
    icon: Bot,
    color: "bg-purple-50 border-purple-200",
    iconColor: "text-purple-700",
    iconBg: "bg-purple-100",
    size: "md",
  },
  {
    title: "Wholesale Sourcing Hub",
    subtitle: "Access exclusive partner vaults to instantly clone, markup, and resell high-demand inventory.",
    icon: Warehouse,
    color: "bg-amber-50 border-amber-200",
    iconColor: "text-amber-700",
    iconBg: "bg-amber-100",
    size: "md",
  },
  {
    title: "Autonomous Fulfillment",
    subtitle: "Connect seamlessly with campus runners, city riders, and secure storage nodes.",
    icon: Truck,
    color: "bg-rose-50 border-rose-200",
    iconColor: "text-rose-700",
    iconBg: "bg-rose-100",
    size: "lg",
  },
];

const FeaturesSection = () => (
  <section className="relative z-10 px-4 py-20 max-w-7xl mx-auto">
    {/* Header */}
    <div className="mb-16">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        whileInView={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary/10 border border-primary/20 text-xs font-bold text-primary uppercase tracking-wider mb-6"
      >
        <Store size={14} />
        Retailer Studio
      </motion.div>

      <motion.h3
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        className="text-4xl md:text-5xl lg:text-6xl font-black font-display text-foreground mb-4 leading-tight"
      >
        Everything to
        <br />
        <span className="text-primary">Scale Your Shop</span>
      </motion.h3>

      <motion.p
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, delay: 0.1 }}
        className="text-lg text-muted-foreground max-w-2xl"
      >
        Powerful tools built for ambitious entrepreneurs. Manage products, creators, ledgers, and logistics—all in one platform.
      </motion.p>
    </div>

    {/* Asymmetrical Grid */}
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 mb-12">
      {features.map((feature, i) => (
        <motion.div
          key={feature.title}
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: i * 0.08 }}
          className={`group border-2 rounded-2xl p-6 transition-all duration-300 hover:shadow-lg hover:-translate-y-1 ${feature.color} ${
            feature.size === "lg" ? "lg:col-span-1 lg:row-span-1" : ""
          }`}
        >
          <div className={`w-12 h-12 rounded-xl ${feature.iconBg} flex items-center justify-center mb-4`}>
            <feature.icon size={24} className={feature.iconColor} />
          </div>
          <h4 className="font-black text-lg text-foreground mb-2 group-hover:text-primary transition-colors">
            {feature.title}
          </h4>
          <p className="text-sm text-muted-foreground leading-relaxed">
            {feature.subtitle}
          </p>
        </motion.div>
      ))}
    </div>

    {/* CTA Section - Bold and Editorial */}
    <motion.div
      initial={{ opacity: 0, y: 40 }}
      whileInView={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.7 }}
      className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary/10 via-card to-card border-2 border-primary/20 p-8 md:p-12 lg:p-16"
    >
      <div className="absolute -right-20 -top-20 w-40 h-40 bg-primary/5 rounded-full blur-3xl" />
      <div className="absolute -left-20 -bottom-20 w-40 h-40 bg-primary/5 rounded-full blur-3xl" />

      <div className="relative z-10 max-w-2xl">
        <motion.h4
          initial={{ opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="text-3xl md:text-4xl font-black font-display text-foreground mb-3 leading-tight"
        >
          Ready to Transform Your Business?
        </motion.h4>

        <motion.p
          initial={{ opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="text-base text-muted-foreground mb-8 leading-relaxed"
        >
          Join thousands of SME vendors who are already using Retailer Studio to grow their businesses with professional tools and insights.
        </motion.p>

        <motion.a
          href="/retailer-studio"
          initial={{ opacity: 0, x: -10 }}
          whileInView={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5, delay: 0.2 }}
          whileHover={{ x: 4 }}
          className="inline-flex items-center gap-3 bg-primary text-primary-foreground font-bold px-8 py-4 rounded-xl hover:shadow-lg transition-all group"
        >
          Get Started Free
          <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform" />
        </motion.a>
      </div>
    </motion.div>
  </section>
);

export default FeaturesSection;
