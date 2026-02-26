const Avatar = ({ name, src, size = "md", isGroup = false, className = "" }) => {
  const sizeClasses = {
    sm: "w-8 h-8 text-[10px]",
    md: "w-11 h-11 text-sm",
    lg: "w-14 h-14 text-base"
  };

  const getInitials = (name) => {
    return name?.split(' ').map(word => word[0]).join('').toUpperCase().substring(0, 2) || '?';
  };

  return (
    <div className={`
      ${sizeClasses[size]} 
      rounded-full overflow-hidden flex items-center justify-center 
      ${isGroup ? 'bg-gradient-to-br from-violet-500 to-fuchsia-600' : 'bg-gradient-to-br from-indigo-500 to-indigo-700'} 
      text-white font-black tracking-tighter shadow-sm transition-all duration-300 flex-shrink-0
      ${className}
    `}>
      {src ? (
        <img
          src={src.startsWith('http') || src.startsWith('blob:') ? src : `https://chatbackend-ruwj.onrender.com${src}`}
          alt={name}
          className="w-full h-full object-cover"
        />
      ) : (
        <span className="leading-none select-none uppercase">{getInitials(name)}</span>
      )}
    </div>
  );
};


export default Avatar;