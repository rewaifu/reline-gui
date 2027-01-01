import { useRef } from "react";
import { useSmoothSpin } from "~/hooks/useSmoothSpin";

export function KumaLogo({ spinning = false }: { spinning?: boolean }) {
        const spinRef = useSmoothSpin<HTMLSpanElement>(spinning);
        const audioRef = useRef<HTMLAudioElement | null>(null);
        const whiteToDark = "fill-white dark:fill-white transition-colors duration-150 group-active:fill-white dark:group-active:fill-primary";

        const handleClick = () => {
                const audio = audioRef.current ?? new Audio(`${import.meta.env.BASE_URL}boop.mp3`);
                audio.volume = 0.05;
                audioRef.current = audio;
                audio.currentTime = 0;
                void audio.play().catch(() => {});
        };

        return(
        <span ref={spinRef} className="inline-flex">
        <svg onClick={handleClick} viewBox="0 0 550 550" fill="none" xmlns="http://www.w3.org/2000/svg" className="group w-7 h-7 text-logo active:text-primary active:dark:text-logo transition duration-150 select-none cursor-pointer active:scale-90">
            <circle cx="275" cy="275" r="275" className={whiteToDark}/>
            <circle cx="275" cy="275" r="250" fill="currentColor"/>
            <circle cx="275" cy="275" r="225" className={whiteToDark}/>
            <path d="M525 275C525 413.071 413.071 525 275 525C136.929 525 25 413.071 25 275L275 275L525 275Z" fill="currentColor"/>
            <circle cx="121" cy="123" r="100" className={whiteToDark}/>
            <circle cx="121" cy="123" r="75" fill="currentColor"/>
            <circle cx="141" cy="143" r="50" className={whiteToDark}/>
            <circle cx="100" cy="100" r="100" transform="matrix(-1 0 0 1 529 23)" className={whiteToDark}/>
            <circle cx="75" cy="75" r="75" transform="matrix(-1 0 0 1 504 48)" fill="currentColor"/>
            <circle cx="50" cy="50" r="50" transform="matrix(-1 0 0 1 459 93)" className={whiteToDark}/>
            <circle cx="275" cy="275" r="200" fill="currentColor"/>
            <circle cx="275" cy="275" r="175" className={whiteToDark}/>
            <path d="M140.15 256.249C115.15 232.249 133.65 194.749 151.65 174.749C169.65 154.749 210.65 138.249 229.15 154.749C247.65 171.249 250.15 195.249 230.65 225.249C211.15 255.249 165.15 280.249 140.15 256.249Z" fill="currentColor"/>
            <circle cx="197.652" cy="197.5" r="13.5" className={whiteToDark}/>
            <path d="M409.849 256.249C434.849 232.249 416.349 194.749 398.349 174.749C380.349 154.749 339.349 138.249 320.849 154.749C302.349 171.249 299.849 195.249 319.349 225.249C338.849 255.249 384.849 280.249 409.849 256.249Z" fill="currentColor"/>
            <circle cx="13.5" cy="13.5" r="13.5" transform="matrix(-1 0 0 1 365.848 184)" className={whiteToDark}/>
            <path d="M264.5 327.766C261.705 328.542 257.624 329.324 252.168 329.506C245.475 329.729 236.546 327.9 229.023 323.014C221.804 318.324 215.694 310.739 213.894 298.54C213.088 293.077 208.005 289.301 202.542 290.107C197.078 290.913 193.302 295.996 194.108 301.46C196.809 319.761 206.464 332.209 218.128 339.786C229.488 347.165 242.559 349.837 252.834 349.494C261.295 349.212 267.731 347.793 272.239 346.316C272.807 346.13 273.344 345.943 273.849 345.758C274.706 346.102 275.676 346.46 276.762 346.816C281.271 348.293 287.706 349.712 296.167 349.994C306.443 350.337 319.513 347.665 330.873 340.286C342.537 332.709 352.193 320.261 354.893 301.96C355.699 296.496 351.923 291.413 346.46 290.607C340.996 289.801 335.913 293.577 335.107 299.04C333.307 311.239 327.197 318.824 319.978 323.514C312.455 328.4 303.526 330.229 296.833 330.006C291.377 329.824 287.296 329.042 284.501 328.266V301.838C285.274 301.408 286.054 300.975 286.839 300.54C302.388 291.918 320 282.152 320 262.5C320 250.1 308.442 245.167 302.608 244.5C296.775 243.833 252.335 243.833 246.501 244.5C240.668 245.167 229.001 249.6 229.001 262C229.001 281.652 246.613 291.418 262.162 300.04C262.948 300.475 263.728 300.908 264.5 301.338V327.766Z" fill="currentColor"/>
            <ellipse cx="249.608" cy="260.5" rx="11.5" ry="9" className={whiteToDark}/>
        </svg>
        </span>

    )
}