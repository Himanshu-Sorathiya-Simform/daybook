import {
	Baby,
	Bike,
	Camera,
	Car,
	Gift,
	GraduationCap,
	Heart,
	House,
	Laptop,
	PiggyBank,
	Plane,
	Shield,
	Smartphone,
	type LucideIcon,
} from "lucide-react";

import type { GoalIcon } from "@/lib/goals/model";

/** The drawing of each fixed Goal icon (BR-F06-04). */
export const GOAL_ICON_MARKS: Record<GoalIcon, LucideIcon> = {
	"piggy-bank": PiggyBank,
	shield: Shield,
	plane: Plane,
	house: House,
	car: Car,
	bike: Bike,
	"graduation-cap": GraduationCap,
	laptop: Laptop,
	smartphone: Smartphone,
	camera: Camera,
	gift: Gift,
	heart: Heart,
	baby: Baby,
};
