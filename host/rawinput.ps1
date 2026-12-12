param([switch]$SelfTest)
$ErrorActionPreference='Stop'
Add-Type -ReferencedAssemblies @('System.Windows.Forms','System.Drawing') -TypeDefinition @'
using System;
using System.Text;
using System.Runtime.InteropServices;
using System.Windows.Forms;
namespace MacroPadRawInput {
  [StructLayout(LayoutKind.Sequential)]
  public struct RAWINPUTDEVICE {
    public ushort usagePage;
    public ushort usage;
    public uint flags;
    public IntPtr hwndTarget;
  }
  [StructLayout(LayoutKind.Sequential)]
  public struct RAWINPUTHEADER {
    public uint dwType;
    public uint dwSize;
    public IntPtr hDevice;
    public IntPtr wParam;
  }
  [StructLayout(LayoutKind.Sequential)]
  public struct RAWKEYBOARD {
    public ushort makeCode;
    public ushort flags;
    public ushort reserved;
    public ushort vKey;
    public uint message;
    public uint extraInformation;
  }
  public sealed class Window: Form {
    const int WM_INPUT=0x00FF;
    const uint RIM_TYPEKEYBOARD=1, RID_INPUT=0x10000003, RIDI_DEVICENAME=0x20000007;
    const uint RIDEV_INPUTSINK=0x00000100;
    const uint WM_KEYDOWN=0x0100, WM_KEYUP=0x0101, WM_SYSKEYDOWN=0x0104, WM_SYSKEYUP=0x0105;

    [DllImport("user32.dll",SetLastError=true)]
    static extern bool RegisterRawInputDevices([In]RAWINPUTDEVICE[] devices,uint count,uint size);
    [DllImport("user32.dll",SetLastError=true)]
    static extern uint GetRawInputData(IntPtr handle,uint command,IntPtr data,ref uint bytes,uint headerSize);
    [DllImport("user32.dll",CharSet=CharSet.Unicode,SetLastError=true)]
    static extern uint GetRawInputDeviceInfo(IntPtr device,uint command,StringBuilder data,ref uint chars);
    static string DeviceName(IntPtr device){
      uint chars=0;
      GetRawInputDeviceInfo(device,RIDI_DEVICENAME,null,ref chars);
      if(chars==0||chars>4096)return "";
      var sb=new StringBuilder((int)chars);
      uint n=GetRawInputDeviceInfo(device,RIDI_DEVICENAME,sb,ref chars);
      return n==uint.MaxValue?"":sb.ToString();
    }
    public Window(){
      ShowInTaskbar=false;
      StartPosition=FormStartPosition.Manual;
      Location=new System.Drawing.Point(-32000,-32000);
      Width=1;Height=1;
      Text="MacroPad host capture";
      Opacity=0;
    }
    protected override void OnHandleCreated(EventArgs e){
      base.OnHandleCreated(e);
      var devices=new[]{new RAWINPUTDEVICE{
        usagePage=1,usage=6,flags=RIDEV_INPUTSINK,hwndTarget=Handle
      }};
      if(!RegisterRawInputDevices(devices,1,(uint)Marshal.SizeOf(typeof(RAWINPUTDEVICE))))
        throw new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error());
    }
    protected override void WndProc(ref Message m){
      if(m.Msg==WM_INPUT){
        uint bytes=0;
        uint hsize=(uint)Marshal.SizeOf(typeof(RAWINPUTHEADER));
        GetRawInputData(m.LParam,RID_INPUT,IntPtr.Zero,ref bytes,hsize);
        if(bytes>=hsize+16 && bytes<=65536){
          IntPtr mem=Marshal.AllocHGlobal((int)bytes);
          try{
            if(GetRawInputData(m.LParam,RID_INPUT,mem,ref bytes,hsize)==bytes){
              var header=(RAWINPUTHEADER)Marshal.PtrToStructure(mem,typeof(RAWINPUTHEADER));
              if(header.dwType==RIM_TYPEKEYBOARD){
                string name=DeviceName(header.hDevice);
                if(name.IndexOf("VID_36AE&PID_246F",StringComparison.OrdinalIgnoreCase)>=0){
                  var k=(RAWKEYBOARD)Marshal.PtrToStructure(IntPtr.Add(mem,(int)hsize),typeof(RAWKEYBOARD));
                  bool down=k.message==WM_KEYDOWN||k.message==WM_SYSKEYDOWN;
                  bool up=k.message==WM_KEYUP||k.message==WM_SYSKEYUP;
                  if(down||up){
                    Console.WriteLine("{\"type\":\"key\",\"device\":\"36ae_246f\",\"vendorId\":13998,"+
                      "\"productId\":9327,\"verifiedTarget\":true,\"vKey\":"+
                      k.vKey+",\"scan\":"+k.makeCode+",\"isDown\":"+(down?"true":"false")+"}");
                    Console.Out.Flush();
                  }
                }
              }
            }
          }finally{Marshal.FreeHGlobal(mem);}
        }
      }
      base.WndProc(ref m);
    }
    public static void StartCapture(){Application.Run(new Window());}
  }
}
'@
if($SelfTest){
  Write-Output 'PASS: Windows Raw Input declarations compiled; no device capture or automation started'
  exit 0
}
[MacroPadRawInput.Window]::StartCapture()
