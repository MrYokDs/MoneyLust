import React, { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { PATHS } from '../routes';
import { useAppSelector, useAppDispatch } from '../store';
import { reorderPortfolios } from '../store/stockPlannerSlice';
import { DataBackupModal } from './DataBackupModal';
import { TradingNoteHeaderWidget } from './TradingNoteHeaderWidget';
import { WebullTokenBadge } from './WebullTokenBadge';
import SidebarBotMascotCard from './SidebarBotMascotCard';
import FloatingBotMascot from './FloatingBotMascot';
import {
  Box,
  Drawer,
  AppBar,
  Toolbar,
  List,
  Typography,
  Divider,
  IconButton,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  useTheme,
  useMediaQuery,
  Avatar,
  Stack,
  Collapse,
  Menu,
  MenuItem,
  ButtonBase,
  Tooltip
} from '@mui/material';
import {
  Menu as MenuIcon,
  ChevronLeft,
  Sun,
  Moon,
  TrendingUp,
  FolderHeart,
  Briefcase,
  ChevronDown,
  ChevronUp,
  GripVertical,
  Target,
  BarChart3,
  Activity,
  Database,
  Pin,
  Bot,
  Wallet
} from 'lucide-react';

const drawerWidth = 260;

interface LayoutProps {
  children: React.ReactNode;
  darkMode: boolean;
  setDarkMode: (val: boolean) => void;
}

/**
 * คอมโพเนนต์เลย์เอาต์หลักของแอปพลิเคชัน (Master Layout)
 * ประกอบด้วยแถบ AppBar ด้านบน, แถบนำทาง Sidebar ด้านข้าง (รองรับการยุบ/ขยาย และการลากจัดลำดับพอร์ต Drag & Drop)
 * 
 * @param props - คุณสมบัติประกอบด้วย children และฟังก์ชันสลับธีม darkMode / setDarkMode
 * @returns JSX Element โครงสร้างเลย์เอาต์หลัก
 */
export const Layout: React.FC<LayoutProps> = ({ children, darkMode, setDarkMode }) => {
  const theme = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [portfoliosOpen, setPortfoliosOpen] = useState(true);
  const [portfolioTab, setPortfolioTab] = useState<'real' | 'sim'>(() =>
    location.pathname === PATHS.WEBULL_REAL ? 'real' : 'sim'
  );
  const [draggedPortfolioId, setDraggedPortfolioId] = useState<string | null>(null);

  useEffect(() => {
    if (location.pathname === PATHS.WEBULL_REAL) {
      setPortfolioTab('real');
    } else if (location.pathname.startsWith('/portfolio/')) {
      setPortfolioTab('sim');
    }
  }, [location.pathname]);

  // สมอและสถานะเมนูดรอปดาวน์โลโก้บนจอมือถือ
  const [logoMenuAnchor, setLogoMenuAnchor] = useState<null | HTMLElement>(null);

  /**
   * เปิดดรอปดาวน์เมนูจากโลโก้ MoneyLust บนมือถือ
   * 
   * @param event - React MouseEvent จากการกดปุ่มโลโก้
   */
  const handleOpenLogoMenu = (event: React.MouseEvent<HTMLElement>) => {
    setLogoMenuAnchor(event.currentTarget);
  };

  /**
   * ปิดดรอปดาวน์เมนูโลโก้บนมือถือ
   */
  const handleCloseLogoMenu = () => {
    setLogoMenuAnchor(null);
  };

  const dispatch = useAppDispatch();
  const portfolios = useAppSelector(state => state.stockPlanner.portfolios);

  // ข้อมูลโปรไฟล์ผู้ใช้ตั้งต้น (เตรียมไว้สำหรับเชื่อมต่อระบบบัญชีผู้ใช้จริงในอนาคต)
  const userProfile = {
    username: 'Username',
    role: 'Role',
    initials: 'U',
  };

  /**
   * สลับสถานะการเปิด/ปิดแถบเมนูด้านข้างสำหรับหน้าจอมือถือ
   * 
   * @returns void
   */
  const handleDrawerToggle = (): void => {
    setMobileOpen(!mobileOpen);
  };

  const currentDrawerWidth = sidebarCollapsed ? 70 : drawerWidth;

  const drawerContent = (
    <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <Box sx={{ flex: '0 1 auto', minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {/* Logo Section */}
        <Toolbar sx={{ display: 'flex', justifyContent: sidebarCollapsed ? 'center' : 'space-between', px: sidebarCollapsed ? 1 : 2, py: 1.75 }}>
          {!sidebarCollapsed && (
            <Stack
              direction="row"
              alignItems="center"
              spacing={1.25}
              onClick={() => {
                navigate(PATHS.MARKET);
                if (isMobile) setMobileOpen(false);
              }}
              sx={{
                cursor: 'pointer',
                userSelect: 'none',
                '&:hover .brand-logo-ring': {
                  transform: 'scale(1.06)',
                  boxShadow: '0 0 18px rgba(16, 185, 129, 0.4), 0 0 10px rgba(229, 193, 88, 0.3)',
                },
              }}
            >
              <Box
                className="brand-logo-ring"
                sx={{
                  width: 40,
                  height: 40,
                  p: '2px',
                  borderRadius: '50%',
                  background: 'linear-gradient(135deg, #10b981 0%, #e5c158 55%, #059669 100%)',
                  boxShadow: '0 0 14px rgba(16, 185, 129, 0.28), 0 0 8px rgba(229, 193, 88, 0.18)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  transition: 'transform 0.2s ease, box-shadow 0.2s ease',
                }}
              >
                <Box
                  component="img"
                  src="/icon-192.png"
                  alt="MoneyLust Logo"
                  sx={{
                    width: '100%',
                    height: '100%',
                    borderRadius: '50%',
                    objectFit: 'cover',
                    display: 'block',
                    backgroundColor: '#0b1120',
                  }}
                />
              </Box>
              <Box sx={{ minWidth: 0 }}>
                <Typography
                  variant="h6"
                  fontWeight={900}
                  sx={{
                    lineHeight: 1.1,
                    letterSpacing: '-0.02em',
                    background:
                      theme.palette.mode === 'light'
                        ? 'linear-gradient(90deg, #047857 0%, #059669 52%, #b4861e 100%)'
                        : 'linear-gradient(90deg, #10b981 0%, #34d399 48%, #e5c158 100%)',
                    WebkitBackgroundClip: 'text',
                    WebkitTextFillColor: 'transparent',
                  }}
                >
                  MoneyLust
                </Typography>
                <Typography
                  variant="caption"
                  sx={{
                    display: 'block',
                    fontSize: '0.56rem',
                    fontWeight: 700,
                    letterSpacing: '0.13em',
                    lineHeight: 1.2,
                    mt: 0.2,
                    color:
                      theme.palette.mode === 'light'
                        ? 'rgba(180, 134, 30, 0.88)'
                        : 'rgba(229, 193, 88, 0.78)',
                  }}
                >
                  THE LUST FOR MONEY
                </Typography>
              </Box>
            </Stack>
          )}
          {sidebarCollapsed && (
            <Tooltip title="ขยายแถบเมนู" placement="right" arrow>
              <Box
                onClick={() => setSidebarCollapsed(false)}
                aria-label="ขยายแถบเมนู"
                sx={{
                  width: 38,
                  height: 38,
                  p: '2px',
                  borderRadius: '50%',
                  background: 'linear-gradient(135deg, #10b981 0%, #e5c158 55%, #059669 100%)',
                  boxShadow: '0 0 12px rgba(16, 185, 129, 0.3), 0 0 6px rgba(229, 193, 88, 0.18)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  cursor: 'pointer',
                  transition: 'transform 0.2s ease, box-shadow 0.2s ease',
                  '&:hover': {
                    transform: 'scale(1.08)',
                    boxShadow: '0 0 16px rgba(16, 185, 129, 0.45), 0 0 10px rgba(229, 193, 88, 0.3)',
                  },
                }}
              >
                <Box
                  component="img"
                  src="/icon-192.png"
                  alt="MoneyLust Logo"
                  sx={{
                    width: '100%',
                    height: '100%',
                    borderRadius: '50%',
                    objectFit: 'cover',
                    display: 'block',
                    backgroundColor: '#0b1120',
                  }}
                />
              </Box>
            </Tooltip>
          )}

          {!isMobile && !sidebarCollapsed && (
            <IconButton
              onClick={() => setSidebarCollapsed(true)}
              size="small"
              sx={{
                opacity: 0.7,
                borderRadius: '8px',
                '&:hover': {
                  opacity: 1,
                  backgroundColor:
                    theme.palette.mode === 'light'
                      ? 'rgba(15, 23, 42, 0.06)'
                      : 'rgba(255, 255, 255, 0.06)',
                },
              }}
            >
              <ChevronLeft size={16} />
            </IconButton>
          )}
        </Toolbar>

        <Divider sx={{ opacity: 0.08, my: 1 }} />

        {/* Navigation list */}
        <List sx={{ px: 1.5 }}>
          {/* Market Overview Menu (ตลาดหุ้น) */}
          <ListItem disablePadding sx={{ display: 'block', mb: 0.5 }}>
            <ListItemButton
              onClick={() => {
                navigate(PATHS.MARKET);
                if (isMobile) setMobileOpen(false);
              }}
              sx={{
                minHeight: 48,
                justifyContent: sidebarCollapsed ? 'center' : 'initial',
                px: 2.5,
                borderRadius: 3,
                transition: 'all 0.2s',
                ...(location.pathname === PATHS.MARKET ? {
                  backgroundColor: 'rgba(16, 185, 129, 0.12)',
                  color: theme.palette.mode === 'light' ? 'primary.dark' : 'primary.light',
                  borderLeft: '4px solid',
                  borderColor: 'primary.main',
                  '& .MuiListItemIcon-root': {
                    color: theme.palette.mode === 'light' ? 'primary.dark' : 'primary.light',
                  },
                } : {
                  color: 'text.secondary',
                  '&:hover': {
                    backgroundColor: theme.palette.mode === 'light' ? 'rgba(0, 0, 0, 0.04)' : 'rgba(255, 255, 255, 0.03)',
                    color: 'text.primary',
                    '& .MuiListItemIcon-root': {
                      color: 'text.primary',
                    }
                  }
                })
              }}
            >
              <ListItemIcon
                sx={{
                  minWidth: 0,
                  mr: sidebarCollapsed ? 0 : 2,
                  justifyContent: 'center',
                  color: 'inherit',
                  transition: 'color 0.2s',
                }}
              >
                <BarChart3 size={20} />
              </ListItemIcon>
              {!sidebarCollapsed && (
                <ListItemText
                  primary="ตลาดหุ้น"
                  primaryTypographyProps={{
                    fontSize: '0.92rem',
                    fontWeight: location.pathname === PATHS.MARKET ? 600 : 500,
                    fontFamily: 'Prompt'
                  }}
                />
              )}
            </ListItemButton>
          </ListItem>

          {/* Main Menu */}
          <ListItem disablePadding sx={{ display: 'block', mb: 0.5 }}>
            <ListItemButton
              onClick={() => {
                navigate(PATHS.PLANNER);
                if (isMobile) setMobileOpen(false);
              }}
              sx={{
                minHeight: 48,
                justifyContent: sidebarCollapsed ? 'center' : 'initial',
                px: 2.5,
                borderRadius: 3,
                transition: 'all 0.2s',
                ...(location.pathname === PATHS.PLANNER ? {
                  backgroundColor: 'rgba(16, 185, 129, 0.12)',
                  color: theme.palette.mode === 'light' ? 'primary.dark' : 'primary.light',
                  borderLeft: '4px solid',
                  borderColor: 'primary.main',
                  '& .MuiListItemIcon-root': {
                    color: theme.palette.mode === 'light' ? 'primary.dark' : 'primary.light',
                  },
                } : {
                  color: 'text.secondary',
                  '&:hover': {
                    backgroundColor: theme.palette.mode === 'light' ? 'rgba(0, 0, 0, 0.04)' : 'rgba(255, 255, 255, 0.03)',
                    color: 'text.primary',
                    '& .MuiListItemIcon-root': {
                      color: 'text.primary',
                    }
                  }
                })
              }}
            >
              <ListItemIcon
                sx={{
                  minWidth: 0,
                  mr: sidebarCollapsed ? 0 : 2,
                  justifyContent: 'center',
                  color: 'inherit',
                  transition: 'color 0.2s',
                }}
              >
                <TrendingUp size={20} />
              </ListItemIcon>
              {!sidebarCollapsed && (
                <ListItemText
                  primary="สร้างแผนการเทรด"
                  primaryTypographyProps={{
                    fontSize: '0.92rem',
                    fontWeight: location.pathname === PATHS.PLANNER ? 600 : 500,
                    fontFamily: 'Prompt'
                  }}
                />
              )}
            </ListItemButton>
          </ListItem>

          {/* Investment Plan Menu (สร้างแผนการลงทุน) */}
          <ListItem disablePadding sx={{ display: 'block', mb: 0.5 }}>
            <ListItemButton
              onClick={() => {
                navigate(PATHS.INVESTMENT_PLAN);
                if (isMobile) setMobileOpen(false);
              }}
              sx={{
                minHeight: 48,
                justifyContent: sidebarCollapsed ? 'center' : 'initial',
                px: 2.5,
                borderRadius: 3,
                transition: 'all 0.2s',
                ...(location.pathname === PATHS.INVESTMENT_PLAN ? {
                  backgroundColor: 'rgba(16, 185, 129, 0.12)',
                  color: theme.palette.mode === 'light' ? 'primary.dark' : 'primary.light',
                  borderLeft: '4px solid',
                  borderColor: 'primary.main',
                  '& .MuiListItemIcon-root': {
                    color: theme.palette.mode === 'light' ? 'primary.dark' : 'primary.light',
                  },
                } : {
                  color: 'text.secondary',
                  '&:hover': {
                    backgroundColor: theme.palette.mode === 'light' ? 'rgba(0, 0, 0, 0.04)' : 'rgba(255, 255, 255, 0.03)',
                    color: 'text.primary',
                    '& .MuiListItemIcon-root': {
                      color: 'text.primary',
                    }
                  }
                })
              }}
            >
              <ListItemIcon
                sx={{
                  minWidth: 0,
                  mr: sidebarCollapsed ? 0 : 2,
                  justifyContent: 'center',
                  color: 'inherit',
                  transition: 'color 0.2s',
                }}
              >
                <Target size={20} />
              </ListItemIcon>
              {!sidebarCollapsed && (
                <ListItemText
                  primary="สร้างแผนการลงทุน"
                  primaryTypographyProps={{
                    fontSize: '0.92rem',
                    fontWeight: location.pathname === PATHS.INVESTMENT_PLAN ? 600 : 500,
                    fontFamily: 'Prompt'
                  }}
                />
              )}
            </ListItemButton>
          </ListItem>

          {/* Trading Bot Simulator Menu (บอทเทรดจำลอง) */}
          <ListItem disablePadding sx={{ display: 'block', mb: 0.5 }}>
            <ListItemButton
              onClick={() => {
                navigate(PATHS.BOT);
                if (isMobile) setMobileOpen(false);
              }}
              sx={{
                minHeight: 48,
                justifyContent: sidebarCollapsed ? 'center' : 'initial',
                px: 2.5,
                borderRadius: 3,
                transition: 'all 0.2s',
                ...(location.pathname === PATHS.BOT ? {
                  backgroundColor: 'rgba(16, 185, 129, 0.12)',
                  color: theme.palette.mode === 'light' ? 'primary.dark' : 'primary.light',
                  borderLeft: '4px solid',
                  borderColor: 'primary.main',
                  '& .MuiListItemIcon-root': {
                    color: theme.palette.mode === 'light' ? 'primary.dark' : 'primary.light',
                  },
                } : {
                  color: 'text.secondary',
                  '&:hover': {
                    backgroundColor: theme.palette.mode === 'light' ? 'rgba(0, 0, 0, 0.04)' : 'rgba(255, 255, 255, 0.03)',
                    color: 'text.primary',
                    '& .MuiListItemIcon-root': {
                      color: 'text.primary',
                    }
                  }
                })
              }}
            >
              <ListItemIcon
                sx={{
                  minWidth: 0,
                  mr: sidebarCollapsed ? 0 : 2,
                  justifyContent: 'center',
                  color: 'inherit',
                  transition: 'color 0.2s',
                }}
              >
                <Bot size={20} />
              </ListItemIcon>
              {!sidebarCollapsed && (
                <ListItemText
                  primary="บอทเทรดจำลอง"
                  primaryTypographyProps={{
                    fontSize: '0.92rem',
                    fontWeight: location.pathname === PATHS.BOT ? 600 : 500,
                    fontFamily: 'Prompt'
                  }}
                />
              )}
            </ListItemButton>
          </ListItem>

          {/* Portfolios Menu Dropdown */}
          <ListItem disablePadding sx={{ display: 'block', mb: 0.5 }}>
            <ListItemButton
              onClick={() => {
                if (sidebarCollapsed) {
                  setSidebarCollapsed(false);
                  setPortfoliosOpen(true);
                } else {
                  setPortfoliosOpen(!portfoliosOpen);
                }
              }}
              sx={{
                minHeight: 48,
                justifyContent: sidebarCollapsed ? 'center' : 'initial',
                px: 2.5,
                borderRadius: 3,
                transition: 'all 0.2s',
                color: 'text.secondary',
                '&:hover': {
                  backgroundColor: theme.palette.mode === 'light' ? 'rgba(0, 0, 0, 0.04)' : 'rgba(255, 255, 255, 0.03)',
                  color: 'text.primary',
                  '& .MuiListItemIcon-root': {
                    color: 'text.primary',
                  }
                }
              }}
            >
              <ListItemIcon
                sx={{
                  minWidth: 0,
                  mr: sidebarCollapsed ? 0 : 2,
                  justifyContent: 'center',
                  color: 'inherit',
                  transition: 'color 0.2s',
                }}
              >
                <Briefcase size={20} />
              </ListItemIcon>
              {!sidebarCollapsed && (
                <>
                  <ListItemText
                    primary="พอร์ตการลงทุน"
                    primaryTypographyProps={{
                      fontSize: '0.92rem',
                      fontWeight: 500,
                      fontFamily: 'Prompt'
                    }}
                  />
                  {portfoliosOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                </>
              )}
            </ListItemButton>
          </ListItem>

          <Collapse in={portfoliosOpen && !sidebarCollapsed} timeout="auto" unmountOnExit>
            <Box sx={{ px: 1.5, pt: 0.75, pb: 0.5 }}>
              {/* แถบ Segmented Tab Switcher: พอร์ตจริง | พอร์ตจำลอง */}
              <Box
                sx={{
                  display: 'flex',
                  gap: '4px',
                  p: '3px',
                  mb: 1,
                  borderRadius: '10px',
                  backgroundColor:
                    theme.palette.mode === 'light'
                      ? 'rgba(15, 23, 42, 0.05)'
                      : 'rgba(255, 255, 255, 0.04)',
                  border: `1px solid ${
                    theme.palette.mode === 'light'
                      ? 'rgba(15, 23, 42, 0.06)'
                      : 'rgba(255, 255, 255, 0.06)'
                  }`,
                }}
              >
                <ButtonBase
                  onClick={() => setPortfolioTab('real')}
                  sx={{
                    flex: 1,
                    py: 0.65,
                    borderRadius: '8px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 0.65,
                    transition: 'all 0.2s ease',
                    backgroundColor:
                      portfolioTab === 'real'
                        ? theme.palette.mode === 'light'
                          ? 'rgba(16, 185, 129, 0.14)'
                          : 'rgba(16, 185, 129, 0.16)'
                        : 'transparent',
                    color:
                      portfolioTab === 'real'
                        ? '#10b981'
                        : 'text.secondary',
                    border:
                      portfolioTab === 'real'
                        ? '1px solid rgba(16, 185, 129, 0.28)'
                        : '1px solid transparent',
                  }}
                >
                  <Box
                    sx={{
                      width: 5,
                      height: 5,
                      borderRadius: '50%',
                      bgcolor: portfolioTab === 'real' ? '#10b981' : 'text.disabled',
                      boxShadow: portfolioTab === 'real' ? '0 0 6px #10b981' : 'none',
                    }}
                  />
                  <Typography
                    sx={{
                      fontFamily: 'Prompt',
                      fontSize: '0.72rem',
                      fontWeight: portfolioTab === 'real' ? 700 : 500,
                      lineHeight: 1.2,
                    }}
                  >
                    พอร์ตจริง
                  </Typography>
                </ButtonBase>

                <ButtonBase
                  onClick={() => setPortfolioTab('sim')}
                  sx={{
                    flex: 1,
                    py: 0.65,
                    borderRadius: '8px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 0.65,
                    transition: 'all 0.2s ease',
                    backgroundColor:
                      portfolioTab === 'sim'
                        ? theme.palette.mode === 'light'
                          ? 'rgba(6, 182, 212, 0.14)'
                          : 'rgba(56, 189, 248, 0.16)'
                        : 'transparent',
                    color:
                      portfolioTab === 'sim'
                        ? theme.palette.mode === 'light'
                          ? '#0284c7'
                          : '#38bdf8'
                        : 'text.secondary',
                    border:
                      portfolioTab === 'sim'
                        ? theme.palette.mode === 'light'
                          ? '1px solid rgba(2, 132, 199, 0.24)'
                          : '1px solid rgba(56, 189, 248, 0.28)'
                        : '1px solid transparent',
                  }}
                >
                  <Typography
                    sx={{
                      fontFamily: 'Prompt',
                      fontSize: '0.72rem',
                      fontWeight: portfolioTab === 'sim' ? 700 : 500,
                      lineHeight: 1.2,
                    }}
                  >
                    พอร์ตจำลอง
                  </Typography>
                </ButtonBase>
              </Box>

              {/* รายการแท็บ: พอร์ตจริง */}
              {portfolioTab === 'real' ? (
                <List component="div" disablePadding>
                  <ListItemButton
                    onClick={() => {
                      navigate(PATHS.WEBULL_REAL);
                      if (isMobile) setMobileOpen(false);
                    }}
                    sx={{
                      minHeight: 40,
                      px: 1.5,
                      borderRadius: '10px',
                      transition: 'all 0.2s ease',
                      ...(location.pathname === PATHS.WEBULL_REAL
                        ? {
                            backgroundColor: 'rgba(16, 185, 129, 0.14)',
                            color: theme.palette.mode === 'light' ? 'success.dark' : '#34d399',
                            border: '1px solid rgba(16, 185, 129, 0.28)',
                          }
                        : {
                            color: 'text.secondary',
                            border: '1px solid transparent',
                            '&:hover': {
                              backgroundColor:
                                theme.palette.mode === 'light'
                                  ? 'rgba(0, 0, 0, 0.04)'
                                  : 'rgba(255, 255, 255, 0.04)',
                              color: 'text.primary',
                            },
                          }),
                    }}
                  >
                    <ListItemIcon
                      sx={{
                        minWidth: 0,
                        mr: 1.25,
                        justifyContent: 'center',
                        color: '#10b981',
                      }}
                    >
                      <Wallet size={16} />
                    </ListItemIcon>
                    <ListItemText
                      primary="Webull"
                      primaryTypographyProps={{
                        fontSize: '0.85rem',
                        fontWeight: location.pathname === PATHS.WEBULL_REAL ? 700 : 500,
                        fontFamily: 'Prompt',
                      }}
                    />
                    <Box
                      component="span"
                      sx={{
                        px: 0.7,
                        py: 0.18,
                        borderRadius: '6px',
                        fontSize: '0.58rem',
                        fontFamily: 'monospace',
                        fontWeight: 800,
                        letterSpacing: '0.04em',
                        color: '#10b981',
                        backgroundColor: 'rgba(16, 185, 129, 0.14)',
                        border: '1px solid rgba(16, 185, 129, 0.3)',
                        lineHeight: 1.1,
                      }}
                    >
                      LIVE
                    </Box>
                  </ListItemButton>
                </List>
              ) : (
                /* รายการแท็บ: พอร์ตจำลอง (Drag & Drop ได้เหมือนเดิม + Scroll เมื่อรายการยาว) */
                <List
                  component="div"
                  disablePadding
                  sx={{
                    maxHeight: '210px',
                    overflowY: 'auto',
                    pr: 0.5,
                    '&::-webkit-scrollbar': { width: 4 },
                    '&::-webkit-scrollbar-thumb': {
                      borderRadius: 4,
                      backgroundColor:
                        theme.palette.mode === 'light'
                          ? 'rgba(15, 23, 42, 0.16)'
                          : 'rgba(255, 255, 255, 0.14)',
                    },
                  }}
                >
                  {portfolios.map((portfolio) => {
                    const pPath = PATHS.PORTFOLIO(portfolio.id);
                    const isActive = location.pathname === pPath;

                    /**
                     * เริ่มต้นการลากรายการพอร์ตโฟลิโอเพื่อสลับลำดับ
                     * 
                     * @param e - DragEvent ของ HTML5
                     * @returns void
                     */
                    const handleDragStart = (e: React.DragEvent<HTMLElement>): void => {
                      setDraggedPortfolioId(portfolio.id);
                      e.dataTransfer.effectAllowed = 'move';
                      setTimeout(() => {
                        (e.target as HTMLElement).style.opacity = '0.5';
                      }, 0);
                    };

                    /**
                     * สิ้นสุดการลากรายการพอร์ตโฟลิโอ คืนค่าความโปร่งใสปกติ
                     * 
                     * @param e - DragEvent ของ HTML5
                     * @returns void
                     */
                    const handleDragEnd = (e: React.DragEvent<HTMLElement>): void => {
                      (e.target as HTMLElement).style.opacity = '1';
                      setDraggedPortfolioId(null);
                    };

                    /**
                     * จัดการเหตุการณ์ลากผ่าน เพื่อเปิดให้สามารถ Drop ได้
                     * 
                     * @param e - DragEvent ของ HTML5
                     * @returns void
                     */
                    const handleDragOver = (e: React.DragEvent<HTMLElement>): void => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                    };

                    /**
                     * ปล่อย (Drop) รายการพอร์ตเพื่อสลับลำดับและอัปเดตลง Redux Store
                     * 
                     * @param e - DragEvent ของ HTML5
                     * @returns void
                     */
                    const handleDrop = (e: React.DragEvent<HTMLElement>): void => {
                      e.preventDefault();
                      if (draggedPortfolioId && draggedPortfolioId !== portfolio.id) {
                        const oldIndex = portfolios.findIndex((p) => p.id === draggedPortfolioId);
                        const newIndex = portfolios.findIndex((p) => p.id === portfolio.id);
                        const newOrder = [...portfolios];
                        const [movedItem] = newOrder.splice(oldIndex, 1);
                        newOrder.splice(newIndex, 0, movedItem);
                        dispatch(reorderPortfolios(newOrder));
                      }
                    };

                    return (
                      <ListItemButton
                        key={portfolio.id}
                        draggable
                        onDragStart={handleDragStart}
                        onDragEnd={handleDragEnd}
                        onDragOver={handleDragOver}
                        onDrop={handleDrop}
                        onClick={() => {
                          navigate(pPath);
                          if (isMobile) setMobileOpen(false);
                        }}
                        sx={{
                          minHeight: 38,
                          px: 1.5,
                          borderRadius: '10px',
                          mb: 0.4,
                          cursor: 'grab',
                          border: '1px solid transparent',
                          transition: 'all 0.2s ease',
                          '&:active': { cursor: 'grabbing' },
                          '&:hover .drag-grip': { opacity: 0.85 },
                          ...(isActive
                            ? {
                                backgroundColor:
                                  theme.palette.mode === 'light'
                                    ? 'rgba(2, 132, 199, 0.1)'
                                    : 'rgba(56, 189, 248, 0.13)',
                                color: theme.palette.mode === 'light' ? 'info.dark' : '#38bdf8',
                                borderColor:
                                  theme.palette.mode === 'light'
                                    ? 'rgba(2, 132, 199, 0.24)'
                                    : 'rgba(56, 189, 248, 0.26)',
                              }
                            : {
                                color: 'text.secondary',
                                '&:hover': {
                                  backgroundColor:
                                    theme.palette.mode === 'light'
                                      ? 'rgba(0, 0, 0, 0.04)'
                                      : 'rgba(255, 255, 255, 0.04)',
                                  color: 'text.primary',
                                },
                              }),
                        }}
                      >
                        <ListItemIcon
                          sx={{
                            minWidth: 0,
                            mr: 1.25,
                            color: isActive ? 'inherit' : 'text.secondary',
                          }}
                        >
                          <FolderHeart size={16} />
                        </ListItemIcon>
                        <ListItemText
                          primary={portfolio.name}
                          primaryTypographyProps={{
                            fontSize: '0.84rem',
                            fontWeight: isActive ? 600 : 400,
                            fontFamily: 'Prompt',
                          }}
                        />
                        <Box
                          className="drag-grip"
                          sx={{
                            display: 'flex',
                            alignItems: 'center',
                            opacity: 0.2,
                            transition: 'opacity 0.15s ease',
                          }}
                        >
                          <GripVertical size={13} />
                        </Box>
                      </ListItemButton>
                    );
                  })}
                </List>
              )}
            </Box>
          </Collapse>
        </List>
      </Box>

      {/* Footer / LustBot Mascot (Desktop only) & App Version */}
      {!sidebarCollapsed && <SidebarBotMascotCard isMobile={isMobile} />}
    </Box>
  );

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', position: 'relative' }}>
      {/* Background decoration */}
      <Box className="ambient-bg" />

      {/* Header / AppBar */}
      <AppBar
        position="fixed"
        elevation={0}
        sx={{
          width: isMobile ? '100%' : `calc(100% - ${currentDrawerWidth}px)`,
          ml: isMobile ? 0 : `${currentDrawerWidth}px`,
          background: theme.palette.mode === 'light' ? 'rgba(248, 250, 252, 0.7)' : 'rgba(11, 15, 25, 0.45)',
          color: theme.palette.text.primary,
          backdropFilter: 'blur(12px) saturate(180%)',
          borderBottom: theme.palette.mode === 'light' ? '1px solid rgba(0, 0, 0, 0.08)' : '1px solid rgba(255, 255, 255, 0.05)',
          zIndex: theme.zIndex.drawer + 1,
          transition: theme.transitions.create(['width', 'margin'], {
            easing: theme.transitions.easing.sharp,
            duration: theme.transitions.duration.leavingScreen,
          }),
        }}
      >
        <Toolbar sx={{ justifyContent: 'space-between', px: { xs: 1.25, sm: 3 }, minHeight: { xs: 56, sm: 64 } }}>
          <Stack direction="row" alignItems="center" spacing={0.5} sx={{ minWidth: 0, flex: 1, mr: { xs: 0.75, sm: 2 } }}>
            {isMobile && (
              <IconButton
                color="inherit"
                aria-label="open drawer"
                edge="start"
                onClick={handleDrawerToggle}
                sx={{ mr: { xs: 0.25, sm: 1 }, p: { xs: 0.5, sm: 1 } }}
              >
                <MenuIcon size={20} />
              </IconButton>
            )}

            <Typography
              variant="h6"
              fontWeight="bold"
              sx={{
                fontFamily: 'Prompt',
                fontSize: { xs: '0.88rem', sm: '1.12rem', md: '1.25rem' },
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                display: 'block',
              }}
            >
              {location.pathname === PATHS.MARKET
                ? 'ภาพรวมตลาดหุ้นสหรัฐฯ'
                : location.pathname === PATHS.PLANNER
                ? 'เครื่องมือคำนวณแบ่งไม้ถัวหุ้น'
                : location.pathname === PATHS.INVESTMENT_PLAN
                ? 'สร้างแผนการลงทุนทบต้น'
                : location.pathname === PATHS.BOT
                ? 'บอทเทรดจำลอง (Paper Bot)'
                : 'การจัดการพอร์ต'}
            </Typography>
          </Stack>

          {/* ฝั่งขวาของ Header: บน Desktop แสดง 4 ไอคอนครบถ้วน, บน Mobile รวมไว้ในดรอปดาวน์เมื่อกด Avatar MM */}
          <Stack direction="row" alignItems="center" spacing={{ xs: 0.25, sm: 1.5 }} sx={{ flexShrink: 0 }}>
            {/* กล่อง 4 เครื่องมือ: Desktop แสดงปกติ, Mobile ซ่อนใน DOM เพื่อรับ Event (Mount เพียง Instance เดียว) */}
            {!isMobile ? (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <WebullTokenBadge />
                <TradingNoteHeaderWidget />
                <DataBackupModal />

                <IconButton
                  onClick={() => setDarkMode(!darkMode)}
                  color="inherit"
                  sx={{ p: 1 }}
                >
                  {darkMode ? <Sun size={18} color="#f59e0b" /> : <Moon size={18} color="#6366f1" />}
                </IconButton>
              </Box>
            ) : (
              <Box sx={{ display: 'none' }}>
                <WebullTokenBadge />
                <TradingNoteHeaderWidget />
                <DataBackupModal />
              </Box>
            )}

            <Divider orientation="vertical" flexItem sx={{ opacity: 0.1, my: 1.5, display: { xs: 'none', sm: 'block' } }} />

            {/* ส่วนโปรไฟล์ผู้ใช้ (บน Mobile แสดง Avatar + Username / Role กดแล้วเปิดดรอปดาวน์) */}
            {isMobile ? (
              <>
                <ButtonBase
                  onClick={handleOpenLogoMenu}
                  aria-label="เปิดเมนูเครื่องมือและการตั้งค่าผู้ใช้"
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1,
                    py: 0.5,
                    px: { xs: 0.75, sm: 1.25 },
                    borderRadius: '24px',
                    background: theme.palette.mode === 'light' ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.06)',
                    border: theme.palette.mode === 'light' ? '1px solid rgba(0,0,0,0.08)' : '1px solid rgba(255,255,255,0.1)',
                    transition: 'all 0.2s',
                    '&:hover': {
                      background: theme.palette.mode === 'light' ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.1)',
                    },
                    '&:active': { transform: 'scale(0.97)' },
                  }}
                >
                  <Avatar
                    sx={{
                      width: 32,
                      height: 32,
                      background: 'linear-gradient(135deg, #10b981 0%, #06b6d4 100%)',
                      fontWeight: 'bold',
                      fontSize: '0.8rem',
                      boxShadow: '0 0 8px rgba(16, 185, 129, 0.35)',
                    }}
                  >
                    {userProfile.initials}
                  </Avatar>
                  <Stack sx={{ textAlign: 'left', minWidth: 0 }}>
                    <Typography
                      variant="subtitle2"
                      fontWeight="bold"
                      sx={{
                        fontFamily: 'Prompt',
                        fontSize: '0.82rem',
                        lineHeight: 1.15,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {userProfile.username}
                    </Typography>
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      sx={{
                        fontFamily: 'Prompt',
                        fontSize: '0.68rem',
                        lineHeight: 1.1,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {userProfile.role}
                    </Typography>
                  </Stack>
                  <ChevronDown size={14} style={{ opacity: 0.6, marginLeft: 2 }} />
                </ButtonBase>

                {/* เมนูดรอปดาวน์สำหรับมือถือ (เริ่มที่หัวข้อเมนูเครื่องมือลัดทันที) */}
                <Menu
                  anchorEl={logoMenuAnchor}
                  open={Boolean(logoMenuAnchor)}
                  onClose={handleCloseLogoMenu}
                  transformOrigin={{ vertical: 'top', horizontal: 'right' }}
                  anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                  PaperProps={{
                    sx: {
                      mt: 1,
                      width: 290,
                      borderRadius: '16px',
                      background: theme.palette.mode === 'light'
                        ? 'rgba(255, 253, 240, 0.98)'
                        : 'rgba(15, 23, 42, 0.96)',
                      backdropFilter: 'blur(20px)',
                      border: theme.palette.mode === 'light'
                        ? '1px solid rgba(0,0,0,0.08)'
                        : '1px solid rgba(255,255,255,0.12)',
                      boxShadow: theme.palette.mode === 'light'
                        ? '0 12px 32px rgba(0,0,0,0.12)'
                        : '0 16px 40px rgba(0,0,0,0.6)',
                      p: 0.75,
                    },
                  }}
                >
                  <Box sx={{ px: 1.5, py: 0.6, mb: 0.25 }}>
                    <Typography
                      variant="caption"
                      sx={{
                        fontWeight: 700,
                        color: 'text.secondary',
                        textTransform: 'uppercase',
                        letterSpacing: '0.5px',
                        fontSize: '0.72rem',
                        fontFamily: 'Prompt',
                      }}
                    >
                      เมนูเครื่องมือลัด
                    </Typography>
                  </Box>

                  {/* 1. Webull OpenAPI & Token */}
                  <MenuItem
                    onClick={() => {
                      handleCloseLogoMenu();
                      window.dispatchEvent(new CustomEvent('open-webull-token-modal'));
                    }}
                    sx={{ borderRadius: '10px', py: 1, mb: 0.5 }}
                  >
                    <ListItemIcon sx={{ minWidth: 36, color: '#10b981' }}>
                      <Activity size={18} />
                    </ListItemIcon>
                    <ListItemText
                      primary="สถานะ Webull OpenAPI"
                      secondary="ตรวจสอบ & ต่ออายุ Token"
                      primaryTypographyProps={{ fontSize: '0.86rem', fontWeight: 600, fontFamily: 'Prompt' }}
                      secondaryTypographyProps={{ fontSize: '0.72rem', fontFamily: 'Prompt' }}
                    />
                  </MenuItem>

                  {/* 2. โน้ตเตือนสติตลาดหุ้น (เลื่อนลงมาเต็มจอ 100dvh) */}
                  <MenuItem
                    onClick={() => {
                      handleCloseLogoMenu();
                      window.dispatchEvent(new CustomEvent('open-trading-note-modal'));
                    }}
                    sx={{ borderRadius: '10px', py: 1, mb: 0.5 }}
                  >
                    <ListItemIcon sx={{ minWidth: 36, color: '#f59e0b' }}>
                      <Pin size={18} />
                    </ListItemIcon>
                    <ListItemText
                      primary="โน้ตเตือนสติตลาดหุ้น"
                      secondary="ช่วงเวลาเข้าซื้อ & ปฏิทินวันหยุด (เต็มจอ)"
                      primaryTypographyProps={{ fontSize: '0.86rem', fontWeight: 600, fontFamily: 'Prompt' }}
                      secondaryTypographyProps={{ fontSize: '0.72rem', fontFamily: 'Prompt' }}
                    />
                  </MenuItem>

                  {/* 3. สำรอง & ซิงค์ข้อมูลคลาวด์ */}
                  <MenuItem
                    onClick={() => {
                      handleCloseLogoMenu();
                      window.dispatchEvent(new CustomEvent('open-data-backup-modal'));
                    }}
                    sx={{ borderRadius: '10px', py: 1, mb: 0.5 }}
                  >
                    <ListItemIcon sx={{ minWidth: 36, color: '#06b6d4' }}>
                      <Database size={18} />
                    </ListItemIcon>
                    <ListItemText
                      primary="สำรอง & ซิงค์ข้อมูล"
                      secondary="GitHub Gist & สำรองไฟล์ JSON"
                      primaryTypographyProps={{ fontSize: '0.86rem', fontWeight: 600, fontFamily: 'Prompt' }}
                      secondaryTypographyProps={{ fontSize: '0.72rem', fontFamily: 'Prompt' }}
                    />
                  </MenuItem>

                  <Divider sx={{ my: 0.75, opacity: 0.1 }} />

                  {/* 4. สลับโหมดแสง / มืด */}
                  <MenuItem
                    onClick={() => {
                      handleCloseLogoMenu();
                      setDarkMode(!darkMode);
                    }}
                    sx={{ borderRadius: '10px', py: 1 }}
                  >
                    <ListItemIcon sx={{ minWidth: 36, color: darkMode ? '#f59e0b' : '#6366f1' }}>
                      {darkMode ? <Sun size={18} /> : <Moon size={18} />}
                    </ListItemIcon>
                    <ListItemText
                      primary={darkMode ? 'เปลี่ยนเป็นธีมสว่าง (Light)' : 'เปลี่ยนเป็นธีมมืด (Dark)'}
                      secondary={darkMode ? 'โหมดพื้นหลังสีสว่าง' : 'โหมดพื้นหลังสีเข้มสบายตา'}
                      primaryTypographyProps={{ fontSize: '0.86rem', fontWeight: 600, fontFamily: 'Prompt' }}
                      secondaryTypographyProps={{ fontSize: '0.72rem', fontFamily: 'Prompt' }}
                    />
                  </MenuItem>
                </Menu>
              </>
            ) : (
              <Stack direction="row" alignItems="center" spacing={1.5}>
                <Avatar
                  sx={{
                    width: { xs: 28, sm: 36 },
                    height: { xs: 28, sm: 36 },
                    background: 'linear-gradient(135deg, #10b981 0%, #06b6d4 100%)',
                    fontWeight: 'bold',
                    fontSize: { xs: '0.75rem', sm: '0.9rem' },
                  }}
                >
                  {userProfile.initials}
                </Avatar>
                <Stack>
                  <Typography variant="subtitle2" fontWeight="bold" fontSize="0.875rem">
                    {userProfile.username}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {userProfile.role}
                  </Typography>
                </Stack>
              </Stack>
            )}
          </Stack>
        </Toolbar>
      </AppBar>

      {/* Side Navigation Drawers */}
      {/* Mobile view */}
      <Drawer
        variant="temporary"
        open={mobileOpen}
        onClose={handleDrawerToggle}
        ModalProps={{ keepMounted: true }}
        sx={{
          display: { xs: 'block', md: 'none' },
          '& .MuiDrawer-paper': {
            boxSizing: 'border-box',
            width: drawerWidth,
            background: theme.palette.mode === 'light' ? '#ffffff' : '#0b0f19',
            borderRight: theme.palette.mode === 'light' ? '1px solid rgba(0, 0, 0, 0.08)' : '1px solid rgba(255, 255, 255, 0.08)',
          },
        }}
      >
        {drawerContent}
      </Drawer>

      {/* Desktop view */}
      {!isMobile && (
        <Drawer
          variant="permanent"
          sx={{
            width: currentDrawerWidth,
            flexShrink: 0,
            whiteSpace: 'nowrap',
            '& .MuiDrawer-paper': {
              width: currentDrawerWidth,
              boxSizing: 'border-box',
              background: theme.palette.mode === 'light' ? '#ffffff' : '#0b0f19',
              borderRight: theme.palette.mode === 'light' ? '1px solid rgba(0, 0, 0, 0.08)' : '1px solid rgba(255, 255, 255, 0.08)',
              overflowX: 'hidden',
              transition: theme.transitions.create('width', {
                easing: theme.transitions.easing.sharp,
                duration: theme.transitions.duration.enteringScreen,
              }),
            },
          }}
        >
          {drawerContent}
        </Drawer>
      )}

      {/* Main Page Area */}
      <Box
        component="main"
        sx={{
          flexGrow: 1,
          p: { xs: 1.25, sm: 2.5, md: 4 },
          pb: { xs: 2, sm: 3, md: 11 },
          width: { xs: '100%', md: `calc(100% - ${currentDrawerWidth}px)` },
          mt: { xs: '56px', sm: '64px' },
          minHeight: { xs: 'calc(100vh - 56px)', sm: 'calc(100vh - 64px)' },
          display: 'flex',
          flexDirection: 'column',
          transition: theme.transitions.create('margin', {
            easing: theme.transitions.easing.sharp,
            duration: theme.transitions.duration.enteringScreen,
          }),
        }}
      >
        {children}
      </Box>

      {/* มาสคอตน้อง LustBot แบบลอยมุมขวาล่างขนาดกะทัดรัด (Desktop เท่านั้น) */}
      <FloatingBotMascot isMobile={isMobile} />
    </Box>
  );
};

export default Layout;
