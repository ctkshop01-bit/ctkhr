import React from "react";
import { CthrMascotV2, MascotV2Pose } from "./CthrMascotV2";

export type MascotPose = MascotV2Pose | "happy" | "cheering" | "working" | "wave" | "celebrate" | "thinking";

interface CthrMascotProps {
  pose?: MascotPose;
  size?: number | string;
  className?: string;
  animate?: boolean;
  bubbleText?: string;
}

export const CthrMascot: React.FC<CthrMascotProps> = ({
  pose = "cheer",
  size = 130,
  className = "",
  animate = true,
  bubbleText,
}) => {
  // Map legacy pose names to V2 pose names
  let v2Pose: MascotV2Pose = "cheer";
  if (pose === "happy" || pose === "default") v2Pose = "default";
  else if (pose === "cheering" || pose === "cheer" || pose === "celebrate") v2Pose = "cheer";
  else if (pose === "wave") v2Pose = "wave";
  else if (pose === "working" || pose === "checkIn") v2Pose = "checkIn";
  else if (pose === "thinking" || pose === "empty") v2Pose = "empty";

  return (
    <CthrMascotV2
      pose={v2Pose}
      size={size}
      className={className}
      animate={animate}
      bubbleText={bubbleText}
    />
  );
};

export default CthrMascot;

