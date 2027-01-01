[CmdletBinding(SupportsShouldProcess = $true)]
param(
  [string]$ResourceGroup = "kgs-lms-prod-rg",
  [string]$VnetName = "kgs-lms-vnet",
  [string]$SubnetName = "kgs-lms-compiler-subnet",
  [string]$NsgName = "nsg-kgs-compiler",
  [string]$VmName = "vm-kgs-compiler"
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

if (-not $PSCmdlet.ShouldProcess("$ResourceGroup/$VmName", "Delete compiler VM, compiler subnet, and NSG")) {
  return
}

az vm delete -g $ResourceGroup -n $VmName --yes
az network vnet subnet delete -g $ResourceGroup --vnet-name $VnetName -n $SubnetName
az network nsg delete -g $ResourceGroup -n $NsgName
