param([switch]$SelfTest)
$ErrorActionPreference='Stop'
[Console]::InputEncoding=[System.Text.Encoding]::UTF8
[Console]::OutputEncoding=[System.Text.Encoding]::UTF8
Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Threading;
namespace MacroPadHostIO {
  [StructLayout(LayoutKind.Sequential)]
  public struct INPUT { public uint type; public INPUTUNION u; }
  [StructLayout(LayoutKind.Explicit)]
  public struct INPUTUNION {
    [FieldOffset(0)] public KEYBDINPUT keyboard;
    [FieldOffset(0)] public MOUSEINPUT mouse;
  }
  [StructLayout(LayoutKind.Sequential)]
  public struct KEYBDINPUT {
    public ushort vk;public ushort scan;public uint flags;public uint time;public UIntPtr extra;
  }
  [StructLayout(LayoutKind.Sequential)]
  public struct MOUSEINPUT {
    public int dx;public int dy;public uint mouseData;public uint flags;public uint time;public UIntPtr extra;
  }
  public static class InputWriter {
    const uint INPUT_MOUSE=0,INPUT_KEYBOARD=1;
    const uint KEYUP=2,UNICODE=4;
    const uint LEFTDOWN=2,LEFTUP=4,RIGHTDOWN=8,RIGHTUP=16,MIDDLEDOWN=32,MIDDLEUP=64;
    const uint XDOWN=128,XUP=256,WHEEL=2048,HWHEEL=4096;
    [DllImport("user32.dll",SetLastError=true)]
    static extern uint SendInput(uint number,[In]INPUT[] data,int size);
    static void Send(params INPUT[] inputs){
      if(inputs.Length==0)return;
      if(SendInput((uint)inputs.Length,inputs,Marshal.SizeOf(typeof(INPUT)))!=(uint)inputs.Length)
        throw new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error());
    }
    static INPUT Key(ushort vk,ushort scan,uint flags){
      return new INPUT{type=INPUT_KEYBOARD,u=new INPUTUNION{keyboard=
        new KEYBDINPUT{vk=vk,scan=scan,flags=flags}}};
    }
    static INPUT Mouse(uint flags,uint data=0){
      return new INPUT{type=INPUT_MOUSE,u=new INPUTUNION{mouse=
        new MOUSEINPUT{flags=flags,mouseData=data}}};
    }
    public static void TypeText(string text){
      if(String.IsNullOrEmpty(text)||text.Length>2048)throw new ArgumentException("Textgrenze");
      foreach(char c in text){
        Send(Key(0,c,UNICODE),Key(0,c,UNICODE|KEYUP));
      }
    }
    static ushort Vk(int hid){
      if(hid>=4&&hid<=29)return (ushort)(0x41+hid-4);
      if(hid>=30&&hid<=38)return (ushort)(0x31+hid-30);
      if(hid==39)return 0x30;
      if(hid>=58&&hid<=69)return (ushort)(0x70+hid-58);
      switch(hid){
        case 40:return 0x0D;case 41:return 0x1B;case 42:return 0x08;case 43:return 0x09;
        case 44:return 0x20;case 73:return 0x2D;case 74:return 0x24;case 75:return 0x21;
        case 76:return 0x2E;case 77:return 0x23;case 78:return 0x22;
        case 79:return 0x27;case 80:return 0x25;case 81:return 0x28;case 82:return 0x26;
        case 224:return 0xA2;case 225:return 0xA0;case 226:return 0xA4;case 227:return 0x5B;
        case 228:return 0xA3;case 229:return 0xA1;case 230:return 0xA5;case 231:return 0x5C;
        default:throw new ArgumentException("HID-Code in Host-Synthese nicht unterstützt: "+hid);
      }
    }
    public static void PressKey(int hid,int holdMs,int[] modifiers){
      if(holdMs<0||holdMs>65535)throw new ArgumentException("Haltezeit");
      var downMods=new List<ushort>();
      try{
        foreach(int m in modifiers){
          if(m<224||m>231)throw new ArgumentException("Modifier ungültig");
          var vk=Vk(m);
          Send(Key(vk,0,0));downMods.Add(vk);
        }
        var key=Vk(hid);
        Send(Key(key,0,0));
        try{Thread.Sleep(holdMs);}
        finally{Send(Key(key,0,KEYUP));}
      }finally{
        for(int i=downMods.Count-1;i>=0;i--)Send(Key(downMods[i],0,KEYUP));
      }
    }
    public static void Click(int button,int holdMs){
      if(holdMs<0||holdMs>65535)throw new ArgumentException("Haltezeit");
      uint down,up,data=0;
      switch(button){
        case 1:down=LEFTDOWN;up=LEFTUP;break;
        case 2:down=RIGHTDOWN;up=RIGHTUP;break;
        case 4:down=MIDDLEDOWN;up=MIDDLEUP;break;
        case 8:down=XDOWN;up=XUP;data=1;break;
        case 16:down=XDOWN;up=XUP;data=2;break;
        default:throw new ArgumentException("Mausknopf");
      }
      Send(Mouse(down,data));
      try{Thread.Sleep(holdMs);}finally{Send(Mouse(up,data));}
    }
    public static void Scroll(string direction){
      switch(direction){
        case "up":Send(Mouse(WHEEL,120));break;
        case "down":Send(Mouse(WHEEL,unchecked((uint)-120)));break;
        case "left":Send(Mouse(HWHEEL,unchecked((uint)-120)));break;
        case "right":Send(Mouse(HWHEEL,120));break;
        default:throw new ArgumentException("Mausrad");
      }
    }
  }
}
'@
if($SelfTest){
  Write-Output 'PASS: Windows SendInput declarations compiled; no key was sent'
  exit 0
}
Write-Output 'READY'
while($null -ne ($line=[Console]::ReadLine())){
  try{
    $msg=$line|ConvertFrom-Json
    if($null -eq $msg -or [string]::IsNullOrWhiteSpace($msg.type)){throw 'Ungültige Aktion'}
    switch([string]$msg.type){
      'text' { [MacroPadHostIO.InputWriter]::TypeText([string]$msg.text) }
      'keyboard.tap' { [MacroPadHostIO.InputWriter]::PressKey([int]$msg.key,[int]$msg.holdMs,@()) }
      'keyboard.chord' { [MacroPadHostIO.InputWriter]::PressKey([int]$msg.key,[int]$msg.holdMs,[int[]]@($msg.modifiers)) }
      'mouse.click' { [MacroPadHostIO.InputWriter]::Click([int]$msg.button,[int]$msg.holdMs) }
      'mouse.wheel' { [MacroPadHostIO.InputWriter]::Scroll([string]$msg.direction) }
      default {throw 'Host-Eingabeaktion nicht unterstützt'}
    }
    Write-Output (@{id=$msg.id;ok=$true}|ConvertTo-Json -Compress)
  }catch{
    Write-Output (@{id=$msg.id;ok=$false;error=$_.Exception.Message}|ConvertTo-Json -Compress)
  }
}
